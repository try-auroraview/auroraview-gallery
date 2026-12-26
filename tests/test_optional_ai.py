"""The Gallery host must register before importing optional model providers."""

import builtins
import sys
from types import SimpleNamespace
from unittest.mock import Mock


class View:
    def __init__(self):
        self.calls = {}

    def bind_call(self, name):
        def bind(handler):
            self.calls[name] = handler
            return handler

        return bind


def test_agent_is_only_constructed_on_demand(monkeypatch):
    from backend import ai_api

    agent = Mock()
    agent.discover_tools.return_value = 0
    agent.get_tools.return_value = []
    library = SimpleNamespace(AgentConfig=Mock(), AuroraAgent=Mock(return_value=agent))
    monkeypatch.setitem(sys.modules, "auroraview_ai", library)
    monkeypatch.setattr(ai_api, "_get_api_key_status", lambda: {"openai": True, "deepseek": False})
    view = View()
    emit = Mock()
    try:
        ai_api.register_ai_apis(view, emit_callback=emit)
        library.AuroraAgent.assert_not_called()
        assert view.calls["ai.get_api_keys"]()["openai"]
        library.AuroraAgent.assert_not_called()
        assert view.calls["ai.get_tools"]() == []
        assert view.calls["ai.get_tools"]() == []
        library.AuroraAgent.assert_called_once()
        assert ai_api.get_ai_agent() is agent
        agent.set_emit_callback.assert_called_once_with(emit)
    finally:
        ai_api.cleanup_ai_agent()
    assert ai_api.get_ai_agent() is None


def test_missing_optional_package_leaves_host_routes_available(monkeypatch):
    from backend import ai_api

    monkeypatch.setitem(sys.modules, "auroraview_ai", None)
    monkeypatch.setenv("OPENAI_API_KEY", "test-only")
    view = View()
    ai_api.register_ai_apis(view, emit_callback=Mock())
    assert view.calls["ai.get_models"]() == []
    assert view.calls["ai.get_tools"]() == []
    result = view.calls["ai.chat"]("test")
    assert result["status"] == "error"
    assert "test-only" not in result["message"]
    ai_api.cleanup_ai_agent()


def test_no_provider_import_during_cold_start(monkeypatch):
    original = builtins.__import__

    def checked(name, *args, **kwargs):
        if name.split(".")[0] in {"auroraview_ai", "pydantic_ai", "openai", "anthropic"}:
            raise AssertionError("Provider loaded on Gallery startup")
        return original(name, *args, **kwargs)

    with monkeypatch.context() as scope:
        for name in list(sys.modules):
            if name == "backend" or name.startswith("backend."):
                scope.delitem(sys.modules, name)
        scope.setattr(builtins, "__import__", checked)
        import backend

        view = View()
        backend.register_ai_apis(view, emit_callback=Mock())
        assert "ai.chat" in view.calls and backend.get_samples_list()
        backend.cleanup_ai_agent()
