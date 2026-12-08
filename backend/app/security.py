"""Password hashing and opaque session token helpers."""

import base64
import hashlib
import hmac
import secrets

import bcrypt

from app.config import get_settings


def _prehash(password: str) -> bytes:
    """Allow long passphrases without bcrypt's 72-byte input limit."""
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    return base64.b64encode(digest)


def hash_password(password: str) -> str:
    """Return a salted bcrypt hash; the plain password is never stored."""
    return bcrypt.hashpw(_prehash(password), bcrypt.gensalt()).decode("ascii")


def verify_password(password: str, password_hash: str) -> bool:
    """Constant-time verification of a password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(_prehash(password), password_hash.encode("ascii"))
    except (ValueError, TypeError):
        return False


def create_session_token() -> str:
    """Generate a cryptographically random opaque token for the session cookie."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """HMAC the token with the application secret before it is stored."""
    secret = get_settings().secret_key.encode("utf-8")
    return hmac.new(secret, token.encode("utf-8"), hashlib.sha256).hexdigest()
