from sqlalchemy import Column, String, BigInteger, Text, Boolean, DateTime
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(BigInteger, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(255), unique=True, nullable=True, index=True)
    first_name = Column(String(100), nullable=True)
    last_name = Column(String(100), nullable=True)
    role = Column(String(100), nullable=True)
    team = Column(String(100), nullable=True)
    active_status = Column(Boolean, default=True)

    @property
    def full_name(self) -> str:
        fn = (self.first_name or "").strip()
        ln = (self.last_name or "").strip()
        if fn and ln:
            if fn.lower().endswith(ln.lower()):
                return fn
            return f"{fn} {ln}"
        return fn or ln or self.username
