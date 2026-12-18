"""Тесты команд и callback-кнопок подписки на уведомления."""

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import commands as commands_module
from commands import setup


class FakeRouter:
    def __init__(self):
        self.message_handlers = {}
        self.callback_handlers = {}

    def message(self, *args, **kwargs):
        def decorator(fn):
            self.message_handlers[fn.__name__] = fn
            return fn

        return decorator

    def callback_query(self, *args, **kwargs):
        def decorator(fn):
            self.callback_handlers[fn.__name__] = fn
            return fn

        return decorator


def make_router_and_backend():
    router = FakeRouter()
    backend = SimpleNamespace(
        sync_user=AsyncMock(return_value={}),
        notify_status=AsyncMock(return_value={"subscribed": False}),
        notify_subscribe=AsyncMock(return_value={"subscribed": True}),
        notify_unsubscribe=AsyncMock(return_value={"subscribed": False}),
    )
    setup(router, backend)
    return router, backend


def make_message():
    message = SimpleNamespace(
        from_user=SimpleNamespace(
            id=123,
            first_name="Иван",
            last_name="",
            username="ivan",
            language_code="ru",
        ),
        answer=AsyncMock(),
        edit_reply_markup=AsyncMock(),
    )
    return message


class BrokenFirstTouchSession:
    def post(self, *args, **kwargs):
        raise RuntimeError("first touch skipped in test")


def make_start_message():
    message = make_message()
    message.text = "/start"
    return message


@pytest.mark.asyncio
async def test_start_hides_subscribe_button_when_already_subscribed(monkeypatch):
    monkeypatch.setattr(
        commands_module,
        "get_first_touch_session",
        lambda: BrokenFirstTouchSession(),
    )
    router, backend = make_router_and_backend()
    backend.notify_status = AsyncMock(return_value={"subscribed": True})
    message = make_start_message()

    await router.message_handlers["start"](message)

    keyboard = message.answer.await_args.kwargs["reply_markup"]
    buttons = [row[0].text for row in keyboard.inline_keyboard]
    assert buttons == ["Открыть каталог"]


@pytest.mark.asyncio
async def test_start_shows_subscribe_button_when_not_subscribed(monkeypatch):
    monkeypatch.setattr(
        commands_module,
        "get_first_touch_session",
        lambda: BrokenFirstTouchSession(),
    )
    router, backend = make_router_and_backend()
    backend.notify_status = AsyncMock(return_value={"subscribed": False})
    message = make_start_message()

    await router.message_handlers["start"](message)

    keyboard = message.answer.await_args.kwargs["reply_markup"]
    buttons = [row[0].text for row in keyboard.inline_keyboard]
    assert buttons == ["Открыть каталог", "Подписаться на новые объекты"]


@pytest.mark.asyncio
async def test_subscribe_callback_reports_success_and_keeps_catalog_button():
    router, backend = make_router_and_backend()
    message = make_message()
    query = SimpleNamespace(
        from_user=SimpleNamespace(id=123),
        message=message,
        answer=AsyncMock(),
    )

    await router.callback_handlers["notify_subscribe_callback"](query)

    backend.notify_subscribe.assert_awaited_once_with(123)
    query.answer.assert_awaited_once_with("✅ Подписка оформлена")
    kwargs = message.edit_reply_markup.await_args.kwargs
    assert kwargs["reply_markup"] is not None
    assert kwargs["reply_markup"].inline_keyboard[0][0].text == "Открыть каталог"
    confirmation = message.answer.await_args.args[0]
    assert "✅ Вы подписаны на уведомления" in confirmation
    assert "/unsubscribe" in confirmation


@pytest.mark.asyncio
async def test_subscribe_callback_reports_already_subscribed():
    router, backend = make_router_and_backend()
    backend.notify_status = AsyncMock(return_value={"subscribed": True})
    message = make_message()
    query = SimpleNamespace(
        from_user=SimpleNamespace(id=123),
        message=message,
        answer=AsyncMock(),
    )

    await router.callback_handlers["notify_subscribe_callback"](query)

    backend.notify_subscribe.assert_not_awaited()
    query.answer.assert_awaited_once_with("ℹ️ Вы уже подписаны")
    assert message.edit_reply_markup.await_args.kwargs["reply_markup"] is not None
    assert "уже подписаны" in message.answer.await_args.args[0]


@pytest.mark.asyncio
async def test_subscribe_callback_does_not_hide_keyboard_on_backend_error():
    router, backend = make_router_and_backend()
    backend.notify_status = AsyncMock(return_value={"_error": 500, "_text": "fail"})
    message = make_message()
    query = SimpleNamespace(
        from_user=SimpleNamespace(id=123),
        message=message,
        answer=AsyncMock(),
    )

    await router.callback_handlers["notify_subscribe_callback"](query)

    backend.notify_subscribe.assert_not_awaited()
    message.edit_reply_markup.assert_not_awaited()
    message.answer.assert_not_awaited()
    assert "Не удалось" in query.answer.await_args.args[0]


@pytest.mark.asyncio
async def test_subscribe_command_handles_subscribe_backend_error():
    router, backend = make_router_and_backend()
    backend.notify_subscribe = AsyncMock(return_value={"_error": 500, "_text": "fail"})
    message = make_message()

    await router.message_handlers["subscribe_command"](message)

    backend.sync_user.assert_awaited_once()
    assert "Не удалось оформить подписку" in message.answer.await_args.args[0]
    assert "уже были подписаны" not in message.answer.await_args.args[0]


@pytest.mark.asyncio
async def test_unsubscribe_command_success():
    router, backend = make_router_and_backend()
    backend.notify_status = AsyncMock(return_value={"subscribed": True})
    message = make_message()

    await router.message_handlers["unsubscribe_command"](message)

    backend.notify_unsubscribe.assert_awaited_once_with(123)
    assert "отписаны" in message.answer.await_args.args[0]
