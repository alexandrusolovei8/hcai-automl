"""Personal API tokens: create, list, revoke and resolve to a user.

Tokens are random (256 bits), so a plain SHA-256 is enough to store them: there
is nothing to brute-force, unlike a password. Lookup is by hash, so comparing
the secret never happens in Python.
"""

import hashlib
import secrets
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from db import models

TOKEN_PREFIX = "hcai_"
MAX_ACTIVE_TOKENS = 10
# Shown in the list so the user can tell tokens apart; reveals ~4 random bytes.
VISIBLE_CHARS = len(TOKEN_PREFIX) + 6


class TooManyTokensError(Exception):
    pass


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def active_tokens(db: Session, user_id: int) -> list[models.ApiToken]:
    return (
        db.query(models.ApiToken)
        .filter(
            models.ApiToken.user_id == user_id, models.ApiToken.revoked_at.is_(None)
        )
        .order_by(models.ApiToken.created_at.desc(), models.ApiToken.id.desc())
        .all()
    )


def create_token(db: Session, user_id: int, name: str) -> tuple[models.ApiToken, str]:
    """New token for the user. Returns the row and the token, shown only once."""
    if len(active_tokens(db, user_id)) >= MAX_ACTIVE_TOKENS:
        raise TooManyTokensError
    token = TOKEN_PREFIX + secrets.token_urlsafe(32)
    row = models.ApiToken(
        user_id=user_id,
        name=name.strip(),
        prefix=token[:VISIBLE_CHARS],
        token_hash=hash_token(token),
        created_at=_now(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, token


def revoke_token(db: Session, user_id: int, token_id: int) -> bool:
    """Revoke one of the user's tokens. False if it is not theirs or already revoked."""
    row = (
        db.query(models.ApiToken)
        .filter(
            models.ApiToken.id == token_id,
            models.ApiToken.user_id == user_id,
            models.ApiToken.revoked_at.is_(None),
        )
        .first()
    )
    if row is None:
        return False
    row.revoked_at = _now()
    db.commit()
    return True


def user_for_token(db: Session, token: str) -> models.User | None:
    """Owner of an active token, or None. Records when the token was last used."""
    if not token.startswith(TOKEN_PREFIX):
        return None
    row = (
        db.query(models.ApiToken)
        .filter(
            models.ApiToken.token_hash == hash_token(token),
            models.ApiToken.revoked_at.is_(None),
        )
        .first()
    )
    if row is None:
        return None
    row.last_used_at = _now()
    db.commit()
    return db.get(models.User, row.user_id)
