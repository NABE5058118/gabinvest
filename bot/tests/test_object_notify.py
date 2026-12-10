"""Тесты вебхука нового объекта: уведомляем только одобренные объекты."""

import json
from unittest.mock import AsyncMock

import pytest

import handlers


class FakeRequest:
    remote = "127.0.0.1"

    def __init__(self, data: dict):
        self._data = data

    async def json(self) -> dict:
        return self._data


def _body(response) -> dict:
    return json.loads(response.text)


@pytest.mark.asyncio
async def test_skips_object_that_is_not_approved(monkeypatch):
    monkeypatch.setattr(
        handlers,
        "_fetch_object",
        AsyncMock(
            return_value={
                "id": "obj-1",
                "title": "Объект",
                "moderation": {"status": "pending"},
            }
        ),
    )
    get_subscribers = AsyncMock(return_value=[{"telegramId": "123"}])
    monkeypatch.setattr(handlers.backend, "get_subscribers", get_subscribers)

    response = await handlers.handle_object_notify(
        FakeRequest({"objectId": "obj-1", "status": "pending"})
    )

    assert response.status == 200
    body = _body(response)
    assert body["notified"] == 0
    assert body["skipped"] is True
    assert body["status"] == "pending"
    get_subscribers.assert_not_awaited()


@pytest.mark.asyncio
async def test_skips_when_backend_reports_rejected(monkeypatch):
    monkeypatch.setattr(
        handlers,
        "_fetch_object",
        AsyncMock(
            return_value={
                "id": "obj-2",
                "moderation": {"status": "rejected"},
            }
        ),
    )
    get_subscribers = AsyncMock(return_value=[{"telegramId": "123"}])
    monkeypatch.setattr(handlers.backend, "get_subscribers", get_subscribers)

    response = await handlers.handle_object_notify(
        FakeRequest({"objectId": "obj-2"})
    )

    body = _body(response)
    assert body["skipped"] is True
    assert body["status"] == "rejected"
    get_subscribers.assert_not_awaited()


@pytest.mark.asyncio
async def test_approved_object_without_subscribers(monkeypatch):
    monkeypatch.setattr(
        handlers,
        "_fetch_object",
        AsyncMock(
            return_value={
                "id": "obj-3",
                "title": "Одобренный объект",
                "moderation": {"status": "approved"},
            }
        ),
    )
    get_subscribers = AsyncMock(return_value=[])
    monkeypatch.setattr(handlers.backend, "get_subscribers", get_subscribers)

    response = await handlers.handle_object_notify(
        FakeRequest({"objectId": "obj-3"})
    )

    body = _body(response)
    assert body["ok"] is True
    assert body["notified"] == 0
    assert body.get("skipped") is None
    get_subscribers.assert_awaited_once_with("obj-3")


@pytest.mark.asyncio
async def test_returns_502_when_object_cannot_be_verified(monkeypatch):
    monkeypatch.setattr(handlers, "_fetch_object", AsyncMock(return_value=None))
    get_subscribers = AsyncMock(return_value=[{"telegramId": "123"}])
    monkeypatch.setattr(handlers.backend, "get_subscribers", get_subscribers)

    response = await handlers.handle_object_notify(
        FakeRequest({"objectId": "obj-4"})
    )

    assert response.status == 502
    get_subscribers.assert_not_awaited()


@pytest.mark.asyncio
async def test_approved_object_message_uses_backend_data(monkeypatch):
    monkeypatch.setattr(
        handlers,
        "_fetch_object",
        AsyncMock(
            return_value={
                "id": "obj-5",
                "title": "ТЦ Призма",
                "type": "Торговый центр",
                "dealType": "rent",
                "location": "ул. Ленина, 1",
                "city": "Москва",
                "price": None,
                "pricePerSqm": 3500,
                "pricePerSqmMin": 1000,
                "priceIndicator": "market",
                "area": 1250.5,
                "image": "/uploads/photo.jpg",
                "moderation": {"status": "approved"},
            }
        ),
    )
    monkeypatch.setattr(
        handlers.backend,
        "get_subscribers",
        AsyncMock(return_value=[{"telegramId": "123"}]),
    )
    monkeypatch.setattr(handlers, "download_image", AsyncMock(return_value=None))
    send = AsyncMock(return_value=True)
    monkeypatch.setattr(handlers, "send_with_retry", send)

    response = await handlers.handle_object_notify(
        FakeRequest({"objectId": "obj-5"})
    )

    body = _body(response)
    assert body == {"ok": True, "notified": 1, "failed": 0}

    sent_text = send.await_args.kwargs["text"]
    assert "Новый объект в аренду" in sent_text
    assert "ТЦ Призма" in sent_text
    assert "Тип: Торговый центр" in sent_text
    assert "Локация: Москва, ул. Ленина, 1" in sent_text
    assert "Площадь: 1 250.5 м²" in sent_text
    assert "Цена: от 1 000 ₽/м² (по рынку)" in sent_text


class TestFormatting:
    def test_sale_price(self):
        assert handlers._format_price({"dealType": "sale", "price": 12_500_000}) == "12 500 000 ₽"

    def test_price_label_wins(self):
        assert (
            handlers._format_price(
                {"dealType": "sale", "price": 1, "priceLabel": "Цена по запросу"}
            )
            == "Цена по запросу"
        )

    def test_rent_price_per_sqm(self):
        assert (
            handlers._format_price({"dealType": "rent", "pricePerSqm": 3500})
            == "3 500 ₽/м²"
        )

    def test_rent_price_range(self):
        assert (
            handlers._format_price(
                {"dealType": "rent", "pricePerSqm": 3500, "pricePerSqmMin": 1000}
            )
            == "от 1 000 ₽/м²"
        )

    def test_missing_price(self):
        assert handlers._format_price({"dealType": "sale"}) == "Цена по запросу"

    def test_relative_image_url(self):
        assert (
            handlers._resolve_image_url("/uploads/photo.jpg")
            == "https://test.backend.example.com/uploads/photo.jpg"
        )
