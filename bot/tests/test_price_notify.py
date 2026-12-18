"""Тесты вебхука изменения цены объекта."""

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
async def test_skips_unapproved_object(monkeypatch):
    monkeypatch.setattr(
        handlers,
        "_fetch_object",
        AsyncMock(
            return_value={
                "id": "obj-1",
                "moderation": {"status": "pending"},
            }
        ),
    )
    get_subscribers = AsyncMock(return_value=[{"telegramId": "123"}])
    monkeypatch.setattr(handlers.backend, "get_subscribers", get_subscribers)

    response = await handlers.handle_price_notify(
        FakeRequest({"objectId": "obj-1", "oldPrice": 100, "price": 90})
    )

    body = _body(response)
    assert body["skipped"] is True
    assert body["status"] == "pending"
    get_subscribers.assert_not_awaited()


@pytest.mark.asyncio
async def test_sends_price_change_message(monkeypatch):
    monkeypatch.setattr(
        handlers,
        "_fetch_object",
        AsyncMock(
            return_value={
                "id": "obj-2",
                "title": "Офис на Ленина",
                "type": "Офис",
                "dealType": "sale",
                "location": "ул. Ленина, 1",
                "city": "Москва",
                "price": 9_000_000,
                "moderation": {"status": "approved"},
            }
        ),
    )
    monkeypatch.setattr(
        handlers.backend,
        "get_subscribers",
        AsyncMock(return_value=[{"telegramId": "123"}]),
    )
    send = AsyncMock(return_value=True)
    monkeypatch.setattr(handlers, "send_with_retry", send)

    response = await handlers.handle_price_notify(
        FakeRequest(
            {
                "objectId": "obj-2",
                "oldPrice": 10_000_000,
                "price": 9_000_000,
            }
        )
    )

    body = _body(response)
    assert body == {"ok": True, "notified": 1, "failed": 0}

    sent_text = send.await_args.kwargs["text"]
    assert "Офис на Ленина" in sent_text
    assert "Старая цена: 10 000 000 ₽" in sent_text
    assert "Новая цена: 9 000 000 ₽" in sent_text


@pytest.mark.asyncio
async def test_uses_old_fields_from_db_when_payload_has_none(monkeypatch):
    monkeypatch.setattr(
        handlers,
        "_fetch_object",
        AsyncMock(
            return_value={
                "id": "obj-3",
                "title": "Аренда",
                "dealType": "rent",
                "pricePerSqm": 1200,
                "oldPricePerSqm": 1000,
                "moderation": {"status": "approved"},
            }
        ),
    )
    monkeypatch.setattr(
        handlers.backend,
        "get_subscribers",
        AsyncMock(return_value=[{"telegramId": "123"}]),
    )
    send = AsyncMock(return_value=True)
    monkeypatch.setattr(handlers, "send_with_retry", send)

    await handlers.handle_price_notify(FakeRequest({"objectId": "obj-3"}))

    sent_text = send.await_args.kwargs["text"]
    assert "Старая цена: 1 000 ₽/м²" in sent_text
    assert "Новая цена: 1 200 ₽/м²" in sent_text
