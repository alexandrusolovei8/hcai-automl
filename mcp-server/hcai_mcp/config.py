"""Settings from the environment. The token is never printed or logged."""

import os
from dataclasses import dataclass, field


class ConfigError(Exception):
    pass


def _flag(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "si", "sí"}


@dataclass(frozen=True)
class Settings:
    api_url: str
    token: str = field(repr=False)
    # start_training is only offered when this is set: training costs time and CPU.
    allow_training: bool = False
    timeout_seconds: float = 60.0

    @classmethod
    def from_env(cls) -> "Settings":
        token = os.getenv("HCAI_API_TOKEN", "").strip()
        if not token:
            raise ConfigError(
                "Falta HCAI_API_TOKEN. Crea un token en la web (Inicio > Acceso para "
                "asistentes) y pásalo en la configuración del cliente MCP."
            )
        return cls(
            api_url=os.getenv("HCAI_API_URL", "http://localhost:8000").rstrip("/"),
            token=token,
            allow_training=_flag(os.getenv("HCAI_ALLOW_TRAINING")),
        )
