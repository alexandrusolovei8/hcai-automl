"""Give an owner to projects created before projects had one.

Projects with ``user_id`` NULL are invisible to everyone after the ownership
fix. Run once from ``backend/`` to hand them to one account:

    python db/assign_orphan_projects.py tu-email@ejemplo.com
"""

import os
import sys

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from db.database import SessionLocal, engine  # noqa: E402
from db.migrate import upgrade_database  # noqa: E402
from db.models import ProjectContext, User  # noqa: E402


def main() -> int:
    if len(sys.argv) != 2:
        print("Uso: python db/assign_orphan_projects.py <email>")
        return 1

    email = sys.argv[1]
    upgrade_database(engine)

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).first()
        if user is None:
            print(f"No existe ningún usuario con el email {email}")
            return 1

        updated = (
            db.query(ProjectContext)
            .filter(ProjectContext.user_id.is_(None))
            .update({ProjectContext.user_id: user.id}, synchronize_session=False)
        )
        db.commit()

    print(f"{updated} proyecto(s) asignados a {email}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
