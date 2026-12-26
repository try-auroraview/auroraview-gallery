"""Exercise packed service registration against the published Python host."""

import atexit
import importlib
import sys
from unittest.mock import MagicMock, patch

import auroraview.core.packed as packed_module
import auroraview.core.webview as webview_module


def test_gallery_startup_registers_service_handlers(monkeypatch):
    factory = MagicMock()
    monkeypatch.setattr(webview_module, "_CoreWebView", factory)
    monkeypatch.setattr(webview_module, "_IS_PACKED_MODE", True)
    monkeypatch.setattr(packed_module, "PACKED_MODE", True)
    monkeypatch.setattr(packed_module, "CLI_DUMP_MODE", False)
    monkeypatch.setattr(packed_module, "CLI_INVOKE_COMMAND", None)
    monkeypatch.setattr(packed_module, "_stdout_writer", packed_module.StdioWriter())
    monkeypatch.setenv("AURORAVIEW_RESTART_CMD", "")
    monkeypatch.delenv("AURORAVIEW_CDP_PORT", raising=False)
    with (
        patch.object(atexit, "register"),
        patch.object(packed_module.signal, "signal"),
        patch.dict(sys.modules),
    ):
        sys.modules.pop("main", None)
        gallery = importlib.import_module("main")
        import backend.child_manager as child_manager

        monkeypatch.setattr(child_manager, "_manager", None)
        monkeypatch.setattr(child_manager.ChildWindowManager, "start", MagicMock(return_value=0))
        gallery.PluginManager = MagicMock()
        gallery.register_ai_apis = None  # Optional providers are outside startup.
        with patch.object(packed_module, "run_api_server") as server:
            gallery.run_gallery()
        server.assert_called_once()
        view = server.call_args[0][0]
        try:
            assert view._core is None
            assert {
                "api.get_samples",
                "api.get_categories",
                "api.run_sample",
                "api.launch_example_as_child",
                "features.get_bookmarks",
            } <= set(view.get_bound_methods())
        finally:
            view.close()
    factory.assert_not_called()
