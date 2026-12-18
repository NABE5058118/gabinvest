"""Вебхук-обработчики от бэкенда: лиды, новые объекты, смена статуса заявки."""

import asyncio
import logging

from aiogram.types import BufferedInputFile, InlineKeyboardButton, InlineKeyboardMarkup
from aiohttp import web

from app import backend, bot_instance
from bot_http import download_image
from config import (
    ADMIN_TELEGRAM_IDS,
    BACKEND_URL,
    BOT_SYNC_SECRET,
    WEB_APP_URL,
)
from messaging import SEND_SEMAPHORE, send_with_retry

logger = logging.getLogger(__name__)


def _format_amount(value) -> str:
    """Отформатировать число в формате 1 000 000 (без копеек для целых)."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return ""
    if number.is_integer():
        number = int(number)
    return f"{number:,}".replace(",", " ")


def _format_price(obj: dict) -> str:
    """Повторить логику каталога: priceLabel -> аренда (₽/м²) -> продажа (₽)."""
    price_label = obj.get("priceLabel")
    if price_label:
        return str(price_label)

    if (obj.get("dealType") or "sale") == "rent":
        per_sqm = obj.get("pricePerSqm")
        per_sqm_min = obj.get("pricePerSqmMin")
        if per_sqm is not None and per_sqm_min is not None:
            return f"от {_format_amount(per_sqm_min)} ₽/м²"
        if per_sqm is not None:
            return f"{_format_amount(per_sqm)} ₽/м²"
        return "Цена по запросу"

    price = obj.get("price")
    if price:
        return f"{_format_amount(price)} ₽"
    return "Цена по запросу"


def _old_price_snapshot(data: dict, obj: dict) -> dict:
    """Собрать снимок прежней цены из payload вебхука (fallback — old* поля БД)."""
    def pick(payload_key: str, object_key: str):
        if payload_key in data:
            return data.get(payload_key)
        return obj.get(object_key)

    return {
        "dealType": (
            data.get("oldDealType")
            or obj.get("dealType")
            or data.get("dealType")
            or "sale"
        ),
        "price": pick("oldPrice", "oldPrice"),
        "priceLabel": pick("oldPriceLabel", "oldPriceLabel"),
        "pricePerSqm": pick("oldPricePerSqm", "oldPricePerSqm"),
        "pricePerSqmMin": pick("oldPricePerSqmMin", "oldPricePerSqmMin"),
    }


def _object_moderation_status(obj: dict) -> str | None:
    moderation = obj.get("moderation")
    if isinstance(moderation, dict):
        status = moderation.get("status")
        if status:
            return str(status)
    for key in ("moderationStatus", "status"):
        status = obj.get(key)
        if status:
            return str(status)
    return None


def _object_image(obj: dict) -> str | None:
    image = obj.get("image")
    if image:
        return str(image)
    images = obj.get("images")
    if isinstance(images, list) and images:
        first = images[0]
        if isinstance(first, dict):
            for key in ("url", "image", "src"):
                if first.get(key):
                    return str(first[key])
        elif isinstance(first, str):
            return first
    return None


def _resolve_image_url(image: str | None) -> str | None:
    """Привести путь из БД (/uploads/...) к абсолютному URL бэкенда."""
    if not image:
        return None
    img_str = str(image).strip()
    if not img_str:
        return None
    if img_str.startswith(("http://", "https://")):
        return img_str
    base = BACKEND_URL.rstrip("/")
    if img_str.startswith("/"):
        return f"{base}{img_str}"
    return f"{base}/uploads/{img_str}"


async def _fetch_object(object_id: str) -> dict | None:
    """Загрузить объект из бэкенда — источник истины для текста уведомления."""
    headers = {}
    if BOT_SYNC_SECRET:
        headers["x-bot-sync-secret"] = BOT_SYNC_SECRET
    data = await backend.get(f"/api/admin/objects/{object_id}", headers=headers)
    if not isinstance(data, dict) or data.get("_error"):
        return None
    return data


def _log_sync_mismatches(object_id: str, payload: dict, obj: dict) -> None:
    """Сравнить данные вебхука с данными в БД, чтобы ловить рассинхронизацию."""
    fields = (
        "title",
        "location",
        "city",
        "price",
        "priceLabel",
        "pricePerSqm",
        "pricePerSqmMin",
        "priceIndicator",
        "dealType",
        "area",
        "landArea",
        "image",
    )
    mismatches = {}
    for field in fields:
        if field not in payload:
            continue
        webhook_value = payload.get(field)
        if field == "image":
            db_value = _object_image(obj)
            # Бот сам подставит картинку из object.image/images.
            if not webhook_value:
                continue
        else:
            db_value = obj.get(field)
        if webhook_value != db_value:
            mismatches[field] = {"webhook": webhook_value, "db": db_value}
    if mismatches:
        logger.warning(
            "Object-notify: webhook payload differs from DB for objectId=%s: %s",
            object_id,
            mismatches,
        )


async def handle_lead_notify(request: web.Request) -> web.Response:
    """Вебхук от бэкенда: новая заявка -> уведомить админов."""
    try:
        data = await request.json()
    except Exception:  # noqa: BLE001
        return web.json_response({"error": "invalid json"}, status=400)
    if not isinstance(data, dict):
        return web.json_response({"error": "invalid json"}, status=400)

    text = data.get("text")
    if not text:
        return web.json_response({"error": "text is required"}, status=400)

    admin_ids = [int(p.strip()) for p in ADMIN_TELEGRAM_IDS.split(",") if p.strip()]
    results: list = []
    for admin_id in admin_ids:
        try:
            await bot_instance.send_message(
                chat_id=admin_id, text=text, parse_mode="HTML"
            )
            results.append({"admin": admin_id, "ok": True})
        except Exception as exc:  # noqa: BLE001
            logger.warning("Lead-notify: failed to notify admin %s: %s", admin_id, exc)
            results.append({"admin": admin_id, "ok": False, "error": str(exc)})

    notified = sum(1 for r in results if r["ok"])
    logger.info("Lead-notify done: notified=%s of %s", notified, len(admin_ids))
    return web.json_response({"ok": True, "notified": notified, "results": results})


async def handle_object_notify(request: web.Request) -> web.Response:
    """Вебхук от бэкенда: новый объект -> рассылка подписчикам.

    Уведомление отправляется только для объектов со статусом модерации
    «Одобрено» (approved). Данные берутся из бэкенда, чтобы они совпадали
    с тем, что хранится в БД (Prisma), а не с устаревшим телом вебхука.
    """
    try:
        data = await request.json()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Object-notify: invalid json from %s: %s", request.remote, exc)
        return web.json_response({"error": "invalid json"}, status=400)

    if not isinstance(data, dict):
        logger.warning("Object-notify: json body is not an object from %s", request.remote)
        return web.json_response({"error": "invalid json"}, status=400)

    object_id = data.get("objectId")
    logger.info(
        "Object-notify: received webhook from %s with data=%s",
        request.remote,
        data,
    )
    if not object_id:
        logger.warning("Object-notify: missing objectId from %s", request.remote)
        return web.json_response({"error": "objectId is required"}, status=400)

    object_id = str(object_id)

    # Проверяем статус модерации и берём актуальные данные объекта из БД.
    obj = await _fetch_object(object_id)
    if obj is None:
        logger.warning(
            "Object-notify: failed to load object objectId=%s from backend", object_id
        )
        return web.json_response(
            {"ok": False, "error": "object not available"}, status=502
        )

    _log_sync_mismatches(object_id, data, obj)

    moderation_status = _object_moderation_status(obj)
    if moderation_status != "approved":
        logger.info(
            "Object-notify: skip objectId=%s, moderation status=%s",
            object_id,
            moderation_status,
        )
        return web.json_response(
            {
                "ok": True,
                "notified": 0,
                "skipped": True,
                "status": moderation_status,
                "message": "Object is not approved",
            }
        )

    # Запросить список подписанных пользователей у бэкенда
    subscribers = await backend.get_subscribers(object_id)
    logger.info(
        "Object-notify: fetched subscribers count=%s for objectId=%s",
        len(subscribers),
        object_id,
    )
    if not subscribers:
        return web.json_response(
            {"ok": True, "notified": 0, "message": "No subscribers"}
        )

    logger.info("Object-notify: subscribers data=%s", subscribers)

    # Данные объекта — из БД бэкенда (payload используется только как fallback).
    title = obj.get("title") or data.get("title") or "Новый объект"
    location = obj.get("location") or data.get("location") or ""
    city = obj.get("city") or ""
    location_label = ", ".join(
        part for part in (str(city).strip(), str(location).strip()) if part
    )
    deal_type = obj.get("dealType") or data.get("dealType") or "sale"
    price_indicator = obj.get("priceIndicator") or data.get("priceIndicator") or ""
    image = _resolve_image_url(_object_image(obj) or data.get("image"))

    price_label = _format_price(obj)
    indicator_label = {
        "below_market": "ниже рынка",
        "market": "по рынку",
        "above_market": "выше рынка",
    }.get(price_indicator, price_indicator)

    area = obj.get("area")
    land_area = obj.get("landArea")

    header = "🏢 Новый объект в аренду!" if deal_type == "rent" else "🏢 Новый объект на продажу!"
    text = header + "\n\n"
    text += f"Объект: {title}\n"
    object_type = obj.get("type") or data.get("type")
    if object_type:
        text += f"Тип: {object_type}\n"
    if location_label:
        text += f"Локация: {location_label}\n"
    if area:
        text += f"Площадь: {_format_amount(area)} м²\n"
    if land_area:
        text += f"Площадь ЗУ: {_format_amount(land_area)} м²\n"
    text += f"Цена: {price_label}"
    if indicator_label:
        text += f" ({indicator_label})"
    text += "\n\nОтписаться от уведомлений: /unsubscribe"

    link = f"{WEB_APP_URL.rstrip('/')}/objects/{object_id}"

    async def send_one(sub: dict) -> bool:
        tg_id = sub.get("telegramId")
        if not tg_id:
            logger.warning("Object-notify: subscriber missing telegramId: %s", sub)
            return False
        try:
            chat_id = int(tg_id)
        except (TypeError, ValueError):
            logger.warning("Object-notify: invalid subscriber telegramId: %s", sub)
            return False

        async with SEND_SEMAPHORE:
            if image:
                img_bytes = await download_image(image, timeout=10)
                if img_bytes:
                    ok = await send_with_retry(
                        bot=bot_instance,
                        chat_id=chat_id,
                        photo=BufferedInputFile(img_bytes, filename="photo.jpg"),
                        caption=text,
                        reply_markup=InlineKeyboardMarkup(
                            inline_keyboard=[
                                [
                                    InlineKeyboardButton(
                                        text="Открыть объект", url=link
                                    )
                                ]
                            ]
                        ),
                    )
                    if ok:
                        logger.info(
                            "Object-notify: successfully sent photo to %s", tg_id
                        )
                        return True
                    logger.warning(
                        "Object-notify: send_photo failed for %s, fallback to text",
                        tg_id,
                    )

            ok = await send_with_retry(
                bot=bot_instance,
                chat_id=chat_id,
                text=text,
                reply_markup=InlineKeyboardMarkup(
                    inline_keyboard=[
                        [InlineKeyboardButton(text="Открыть объект", url=link)]
                    ]
                ),
            )
            if ok:
                logger.info("Object-notify: successfully sent to %s", tg_id)
            return ok

    results = await asyncio.gather(*(send_one(sub) for sub in subscribers))
    notified = sum(1 for ok in results if ok)
    failed = len(results) - notified

    logger.info(
        "Object-notify done: notified=%s failed=%s for objectId=%s",
        notified,
        failed,
        object_id,
    )
    return web.json_response({"ok": True, "notified": notified, "failed": failed})


async def handle_price_notify(request: web.Request) -> web.Response:
    """Вебхук от бэкенда: изменение цены одобренного объекта -> подписчикам."""
    try:
        data = await request.json()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Price-notify: invalid json from %s: %s", request.remote, exc)
        return web.json_response({"error": "invalid json"}, status=400)

    if not isinstance(data, dict):
        logger.warning("Price-notify: json body is not an object from %s", request.remote)
        return web.json_response({"error": "invalid json"}, status=400)

    object_id = data.get("objectId")
    logger.info(
        "Price-notify: received webhook from %s with data=%s",
        request.remote,
        data,
    )
    if not object_id:
        logger.warning("Price-notify: missing objectId from %s", request.remote)
        return web.json_response({"error": "objectId is required"}, status=400)

    object_id = str(object_id)

    obj = await _fetch_object(object_id)
    if obj is None:
        logger.warning(
            "Price-notify: failed to load object objectId=%s from backend", object_id
        )
        return web.json_response(
            {"ok": False, "error": "object not available"}, status=502
        )

    _log_sync_mismatches(object_id, data, obj)

    moderation_status = _object_moderation_status(obj)
    if moderation_status != "approved":
        logger.info(
            "Price-notify: skip objectId=%s, moderation status=%s",
            object_id,
            moderation_status,
        )
        return web.json_response(
            {
                "ok": True,
                "notified": 0,
                "skipped": True,
                "status": moderation_status,
                "message": "Object is not approved",
            }
        )

    subscribers = await backend.get_subscribers(object_id)
    logger.info(
        "Price-notify: fetched subscribers count=%s for objectId=%s",
        len(subscribers),
        object_id,
    )
    if not subscribers:
        return web.json_response(
            {"ok": True, "notified": 0, "message": "No subscribers"}
        )

    title = obj.get("title") or data.get("title") or "Объект"
    location = obj.get("location") or data.get("location") or ""
    city = obj.get("city") or ""
    location_label = ", ".join(
        part for part in (str(city).strip(), str(location).strip()) if part
    )
    deal_type = obj.get("dealType") or data.get("dealType") or "sale"
    price_indicator = obj.get("priceIndicator") or data.get("priceIndicator") or ""
    object_type = obj.get("type") or data.get("type")
    area = obj.get("area")
    land_area = obj.get("landArea")

    old_snapshot = _old_price_snapshot(data, obj)
    old_price_label = _format_price(old_snapshot)
    new_price_label = _format_price(obj)
    indicator_label = {
        "below_market": "ниже рынка",
        "market": "по рынку",
        "above_market": "выше рынка",
    }.get(price_indicator, price_indicator)

    header = "🏷 Цена объекта изменилась!"
    if deal_type == "rent":
        header = "🏷 Цена аренды изменилась!"
    text = header + "\n\n"
    text += f"Объект: {title}\n"
    if object_type:
        text += f"Тип: {object_type}\n"
    if location_label:
        text += f"Локация: {location_label}\n"
    if area:
        text += f"Площадь: {_format_amount(area)} м²\n"
    if land_area:
        text += f"Площадь ЗУ: {_format_amount(land_area)} м²\n"
    text += f"Старая цена: {old_price_label}\n"
    text += f"Новая цена: {new_price_label}"
    if indicator_label:
        text += f" ({indicator_label})"
    text += "\n\nОтписаться от уведомлений: /unsubscribe"

    link = f"{WEB_APP_URL.rstrip('/')}/objects/{object_id}"

    async def send_one(sub: dict) -> bool:
        tg_id = sub.get("telegramId")
        if not tg_id:
            logger.warning("Price-notify: subscriber missing telegramId: %s", sub)
            return False
        try:
            chat_id = int(tg_id)
        except (TypeError, ValueError):
            logger.warning("Price-notify: invalid subscriber telegramId: %s", sub)
            return False

        async with SEND_SEMAPHORE:
            ok = await send_with_retry(
                bot=bot_instance,
                chat_id=chat_id,
                text=text,
                reply_markup=InlineKeyboardMarkup(
                    inline_keyboard=[
                        [InlineKeyboardButton(text="Открыть объект", url=link)]
                    ]
                ),
            )
            if ok:
                logger.info("Price-notify: successfully sent to %s", tg_id)
            return ok

    results = await asyncio.gather(*(send_one(sub) for sub in subscribers))
    notified = sum(1 for ok in results if ok)
    failed = len(results) - notified

    logger.info(
        "Price-notify done: notified=%s failed=%s for objectId=%s",
        notified,
        failed,
        object_id,
    )
    return web.json_response({"ok": True, "notified": notified, "failed": failed})


async def handle_status_notify(request: web.Request) -> web.Response:
    """Вебхук от бэкенда: смена статуса заявки -> уведомить клиента."""
    try:
        data = await request.json()
    except Exception:  # noqa: BLE001
        return web.json_response({"error": "invalid json"}, status=400)
    if not isinstance(data, dict):
        return web.json_response({"error": "invalid json"}, status=400)

    client_tg_id = data.get("clientTelegramId")
    text = data.get("text")
    if not client_tg_id or not text:
        return web.json_response(
            {"error": "clientTelegramId and text are required"}, status=400
        )

    try:
        await bot_instance.send_message(
            chat_id=int(client_tg_id), text=text, parse_mode="HTML"
        )
        logger.info("Status-notify sent to client %s", client_tg_id)
        return web.json_response({"ok": True, "client": client_tg_id})
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "Status-notify: failed to notify client %s: %s", client_tg_id, exc
        )
        return web.json_response({"ok": False, "error": str(exc)}, status=500)
