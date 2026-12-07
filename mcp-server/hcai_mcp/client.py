"""HTTP client of the AutoML REST API, authenticated with a personal token.

Every check (ownership, training config) stays in the API; this module only
turns its answers and errors into plain data for the tools.
"""

from typing import Any

import httpx


class ApiError(Exception):
    """The API refused or failed; the message is safe to show to the user."""


_STATUS_MESSAGES = {
    401: "El token no es válido o se ha revocado. Crea otro en la web.",
    404: "No existe o no es tuyo.",
}


def _error_message(response: httpx.Response) -> str:
    detail: Any = None
    try:
        detail = response.json().get("detail")
    except ValueError:
        pass
    if isinstance(detail, str) and detail:
        if response.status_code == 401:
            return _STATUS_MESSAGES[401]
        return detail
    if isinstance(detail, list):
        # FastAPI validation errors: say which field and why.
        parts = []
        for item in detail:
            where = ".".join(str(p) for p in item.get("loc", []) if p != "body")
            parts.append(f"{where}: {item.get('msg', 'valor no válido')}")
        return "Configuración no válida. " + "; ".join(parts)
    return _STATUS_MESSAGES.get(
        response.status_code, f"La API respondió con el código {response.status_code}."
    )


class AutoMLClient:
    def __init__(self, http: httpx.Client):
        self._http = http

    @classmethod
    def connect(cls, api_url: str, token: str, timeout: float = 60.0) -> "AutoMLClient":
        return cls(
            httpx.Client(
                base_url=api_url,
                headers={"Authorization": f"Bearer {token}"},
                timeout=timeout,
            )
        )

    def _request(self, method: str, path: str, **kwargs: Any) -> Any:
        try:
            response = self._http.request(method, path, **kwargs)
        except httpx.HTTPError:
            raise ApiError(
                "No se pudo conectar con la API. ¿Está el backend en marcha?"
            ) from None
        if response.status_code >= 400:
            raise ApiError(_error_message(response))
        return response.json() if response.content else None

    def projects(self) -> list[dict]:
        return self._request("GET", "/dataset/projects")

    def experiments(self, project_id: int) -> list[dict]:
        return self._request("GET", f"/dataset/{project_id}/experiments")

    def experiment(self, project_id: int, experiment_id: int) -> dict:
        return self._request(
            "GET", f"/dataset/{project_id}/experiments/{experiment_id}"
        )

    def groups(
        self, project_id: int, experiment_id: int, column: str | None = None
    ) -> dict:
        params = {"column": column} if column else None
        return self._request(
            "GET",
            f"/dataset/{project_id}/experiments/{experiment_id}/groups",
            params=params,
        )

    def start_training(self, project_id: int, config: dict) -> dict:
        return self._request("POST", f"/dataset/{project_id}/train", json=config)

    def status(self, project_id: int) -> dict:
        return self._request("GET", f"/dataset/{project_id}/status")

    def explain(self, project_id: int, row: dict) -> dict:
        return self._request(
            "POST", f"/datasets/predict/explain/{project_id}", json=row
        )
