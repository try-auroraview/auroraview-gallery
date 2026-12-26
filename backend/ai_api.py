# Copyright (c) 2025 Long Hao
# Licensed under the MIT License
"""AI Agent API for AuroraView Gallery.

This module provides the backend API handlers for the AI Agent sidebar,
enabling natural language interaction with the Gallery application.
Uses the auroraview-ai package for Pydantic AI-based agent functionality.
"""

from __future__ import annotations

import asyncio
import logging
import os
import sys
import threading
from typing import TYPE_CHECKING, Any, Callable

from . import ai_runtime

# Optional development override. Provider imports stay off the startup path.
_ai_src = os.environ.get("AURORAVIEW_AI_SRC")
if _ai_src and _ai_src not in sys.path:
    sys.path.insert(0, _ai_src)

if TYPE_CHECKING:
    from auroraview import WebView
    from auroraview_ai import AuroraAgent

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an AI assistant integrated into AuroraView Gallery.
You help users explore and run code examples, understand AuroraView features,
and provide guidance on WebView development.

Available capabilities:
- Run Python examples from the gallery
- Explain code and concepts
- Help with AuroraView API usage
- Answer questions about WebView development

Be concise and helpful. When referencing code examples, mention them by name."""


# Global AI agent instance
_ai_agent: AuroraAgent | None = None
_ai_agent_error: str | None = None
_agent_lock = threading.Lock()
_active_view: object | None = None


def get_ai_agent() -> AuroraAgent | None:
    """Get the global AI agent instance."""
    return _ai_agent


def _get_api_key_status() -> dict[str, bool]:
    """Check which API keys are configured."""
    return {
        "openai": bool(os.environ.get("OPENAI_API_KEY")),
        "anthropic": bool(os.environ.get("ANTHROPIC_API_KEY")),
        "gemini": bool(os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")),
        "google": bool(os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")),
        "deepseek": bool(os.environ.get("DEEPSEEK_API_KEY")),
        "groq": bool(os.environ.get("GROQ_API_KEY")),
        "ollama": bool(os.environ.get("OLLAMA_BASE_URL")),
    }


# Type alias for emit callback
EmitCallback = Callable[[str, dict[str, Any]], None]


def register_ai_apis(
    webview: "WebView", emit_callback: EmitCallback | None = None
) -> dict[str, Callable[..., Any]]:
    """Register AI Agent API handlers with WebView.

    Args:
        webview: WebView instance to register APIs with
        emit_callback: Optional emit callback for sending events to frontend.
            If None, will use webview.create_emitter() (development mode).
            In packed mode, pass the packed_emit_callback to ensure events
            are sent via stdout to the Rust CLI.

    Returns:
        Dict of API function references for cleanup
    """
    global _ai_agent, _ai_agent_error, _active_view

    # Register the interface now. Construct a provider only on an AI request.
    api_keys = _get_api_key_status()
    logger.info("API key status checked.")

    if api_keys["openai"]:
        default_model = "gpt-4o"
    elif api_keys["anthropic"]:
        default_model = "claude-3-5-sonnet-20241022"
    elif api_keys["gemini"]:
        default_model = "gemini-2.0-flash-exp"
    elif api_keys["deepseek"]:
        default_model = "deepseek-chat"
    elif api_keys["ollama"]:
        default_model = "llama3.2"
    else:
        default_model = None

    logger.info("Selected default model: %s", default_model or "none")

    # Set up event emission for development mode if no callback provided
    effective_emit_callback = emit_callback
    if effective_emit_callback is None:
        # Development mode: create thread-safe emitter once at registration time
        _thread_safe_emitter = None

        def get_emitter():
            """Get or create thread-safe emitter lazily on main thread."""
            nonlocal _thread_safe_emitter
            if _thread_safe_emitter is None:
                try:
                    _thread_safe_emitter = webview.create_emitter()
                except Exception as e:
                    logger.warning("Failed to create emitter: %s", e)
                    return None
            return _thread_safe_emitter

        # Initialize emitter on main thread
        get_emitter()

        def dev_emit_callback(event_name: str, data: dict[str, Any]) -> None:
            """Forward events to WebView via emitter in dev mode."""
            try:
                emitter = get_emitter()
                if emitter:
                    emitter.emit(event_name, data)
            except Exception as e:
                logger.debug("Failed to emit event: %s", e)

        effective_emit_callback = dev_emit_callback

    registration = object()
    with _agent_lock:
        _active_view = registration
        _ai_agent = None
        _ai_agent_error = None if default_model else "Configure an AI provider to enable chat."

    def resolve_agent() -> AuroraAgent | None:
        global _ai_agent, _ai_agent_error

        with _agent_lock:
            if _active_view is not registration:
                return None
            if _ai_agent is not None or _ai_agent_error is not None:
                return _ai_agent
            try:
                ai_runtime.activate()
                from auroraview_ai import AgentConfig, AuroraAgent

                config = AgentConfig(model=default_model, system_prompt=SYSTEM_PROMPT)
                if default_model and default_model.startswith("deepseek-"):
                    config.api_key = os.environ.get("DEEPSEEK_API_KEY")
                agent = AuroraAgent(
                    config=config,
                    webview=webview,
                    emit_callback=effective_emit_callback,
                    auto_discover_apis=True,
                )
                agent.set_emit_callback(effective_emit_callback)
                agent.discover_tools()
            except ImportError:
                _ai_agent_error = "Install the optional AI package to enable chat."
            except Exception as exc:
                logger.warning("AI provider initialization failed (%s)", type(exc).__name__)
                _ai_agent_error = "AI provider initialization failed."
            else:
                _ai_agent = agent
            return _ai_agent

    # ==================== API Handlers ====================

    @webview.bind_call("ai.chat")
    def ai_chat(message: str, session_id: str | None = None) -> dict[str, Any]:
        """Send a message to the AI agent.

        Args:
            message: User message text
            session_id: Optional session ID for conversation continuity

        Returns:
            Dict with status and response or error
        """
        agent = resolve_agent()
        if agent is None:
            return {"status": "error", "message": _ai_agent_error or "AI agent not initialized"}

        try:
            response = agent.chat_sync(message, session_id=session_id)
            return {"status": "ok", "response": response}
        except ImportError as e:
            return {
                "status": "error",
                "message": f"Missing AI package: {e}. Install with: pip install pydantic-ai-slim[openai]",
            }
        except Exception as e:
            logger.exception("Error in ai.chat")
            return {"status": "error", "message": str(e)}

    @webview.bind_call("ai.chat_stream")
    def ai_chat_stream(message: str, session_id: str | None = None) -> dict[str, Any]:
        """Send a message with streaming response.

        The response will be streamed via AG-UI events (agui:text_message_content).

        Args:
            message: User message text
            session_id: Optional session ID

        Returns:
            Dict with status (streaming is handled via events)
        """
        agent = resolve_agent()
        if agent is None:
            return {"status": "error", "message": _ai_agent_error or "AI agent not initialized"}

        async def stream_chat():
            try:
                async for _ in agent.chat_stream(message, session_id=session_id):
                    pass  # Events are emitted via callback
            except Exception as e:
                logger.exception("Error in streaming chat")
                # Emit error via callback
                if effective_emit_callback:
                    effective_emit_callback("agui:run_error", {"message": str(e)})

        def run_async():
            asyncio.run(stream_chat())

        # Run in background thread
        thread = threading.Thread(target=run_async, daemon=True)
        thread.start()

        return {"status": "streaming"}

    @webview.bind_call("ai.get_config")
    def ai_get_config() -> dict[str, Any]:
        """Get current AI configuration.

        Returns:
            Dict with model, temperature, provider, etc.
        """
        agent = resolve_agent()
        if agent is None:
            return {
                "status": "error",
                "message": _ai_agent_error or "AI agent not initialized",
                "model": default_model or "unavailable",
                "provider": "none",
            }

        return {
            "model": agent.config.model,
            "temperature": agent.config.temperature,
            "max_tokens": agent.config.max_tokens,
            "provider": agent.config.infer_provider().value,
        }

    @webview.bind_call("ai.set_config")
    def ai_set_config(
        model: str | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
        system_prompt: str | None = None,
    ) -> dict[str, Any]:
        """Update AI configuration.

        Args:
            model: New model name
            temperature: New temperature (0.0 - 2.0)
            max_tokens: New max tokens
            system_prompt: New system prompt

        Returns:
            Updated configuration
        """
        agent = resolve_agent()
        if agent is None:
            return {"status": "error", "message": _ai_agent_error or "AI agent not initialized"}

        if model is not None:
            # Set provider-specific API key BEFORE switching models
            # This ensures the new agent is created with correct credentials
            if model.startswith("deepseek-"):
                api_key = os.environ.get("DEEPSEEK_API_KEY")
                if not api_key:
                    return {
                        "status": "error",
                        "message": "DEEPSEEK_API_KEY environment variable not set",
                    }
                agent.config.api_key = api_key
            else:
                agent.config.api_key = None
            # Update model - this recreates the internal agent with new config
            agent.model = model
        if temperature is not None:
            agent.config.temperature = max(0.0, min(2.0, temperature))
        if max_tokens is not None:
            agent.config.max_tokens = max_tokens
        if system_prompt is not None:
            agent.config.system_prompt = system_prompt

        return ai_get_config()

    @webview.bind_call("ai.get_models")
    def ai_get_models(provider: str | None = None) -> list[dict[str, Any]]:
        """Get available AI models.

        Args:
            provider: Optional provider filter (openai, anthropic, etc.)

        Returns:
            List of model info dicts
        """
        try:
            ai_runtime.activate()
            from auroraview_ai import AVAILABLE_MODELS, ProviderType, get_models_for_provider
        except ImportError:
            return []
        api_keys = _get_api_key_status()

        if provider:
            try:
                ptype = ProviderType(provider)
                models = get_models_for_provider(ptype)
            except ValueError:
                models = []
        else:
            models = AVAILABLE_MODELS

        return [
            {
                "id": m.id,
                "name": m.name,
                "provider": m.provider.value,
                "description": m.description,
                "context_window": m.context_window,
                "supports_vision": m.supports_vision,
                "supports_tools": m.supports_tools,
                "available": api_keys.get(m.provider.value, False),
            }
            for m in models
        ]

    @webview.bind_call("ai.get_api_keys")
    def ai_get_api_keys() -> dict[str, bool]:
        """Check which API keys are configured.

        Returns:
            Dict mapping provider name to availability
        """
        return _get_api_key_status()

    @webview.bind_call("ai.get_tools")
    def ai_get_tools() -> list[dict[str, Any]]:
        """Get available AI tools.

        Returns:
            List of tool definitions
        """
        agent = resolve_agent()
        if agent is None:
            return []

        return [
            {
                "name": t.name,
                "description": t.description,
                "parameters": t.get_schema(),
            }
            for t in agent.get_tools()
        ]

    @webview.bind_call("ai.get_session")
    def ai_get_session(session_id: str | None = None) -> dict[str, Any]:
        """Get session information.

        Args:
            session_id: Optional specific session ID

        Returns:
            Session info with messages
        """
        agent = resolve_agent()
        if agent is None:
            return {"status": "error", "message": _ai_agent_error or "AI agent not initialized"}

        sid = agent.get_session(session_id)
        messages = agent._sessions.get(sid, [])
        return {
            "id": sid,
            "messages": messages,
        }

    @webview.bind_call("ai.clear_session")
    def ai_clear_session(session_id: str | None = None) -> dict[str, Any]:
        """Clear chat session.

        Args:
            session_id: Optional specific session ID

        Returns:
            Status dict
        """
        agent = resolve_agent()
        if agent is None:
            return {"status": "error", "message": _ai_agent_error or "AI agent not initialized"}

        agent.clear_session(session_id)
        return {"status": "ok"}

    @webview.bind_call("ai.discover_tools")
    def ai_discover_tools() -> dict[str, Any]:
        """Re-discover tools from bound APIs.

        Returns:
            Number of tools discovered
        """
        agent = resolve_agent()
        if agent is None:
            return {"status": "error", "message": _ai_agent_error or "AI agent not initialized"}

        count = agent.discover_tools()
        return {"status": "ok", "count": count}

    logger.info("Registered AI Agent APIs")

    return {
        "ai_chat": ai_chat,
        "ai_get_config": ai_get_config,
        "ai_set_config": ai_set_config,
        "ai_get_models": ai_get_models,
        "ai_get_tools": ai_get_tools,
    }


def cleanup_ai_agent() -> None:
    """Cleanup AI agent resources."""
    global _active_view, _ai_agent, _ai_agent_error
    with _agent_lock:
        _active_view = None
        _ai_agent = None
        _ai_agent_error = None
    logger.info("AI Agent cleaned up")
