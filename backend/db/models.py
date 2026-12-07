from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Enum as SAEnum
from schemas import ProjectStatus
from db.database import Base


class User(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    last_name = Column(String, index=True)
    age = Column(Integer)
    email = Column(String, unique=True, index=True)
    hashed_pwd = Column(String)
    experience_level = Column(String)


class Glossary(Base):
    __tablename__ = "glosario"

    id = Column(Integer, primary_key=True, index=True)
    term = Column(String)
    definition = Column(String)
    expert_level = Column(String)


class ProjectContext(Base):
    __tablename__ = "contexto_proyecto"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    scope = Column(String)
    criticality = Column(String)
    file_path = Column(String)
    test_file_path = Column(String, nullable=True)
    openml_task_id = Column(Integer, nullable=True)
    dataset_description = Column(String, nullable=True)
    status = Column(SAEnum(ProjectStatus), default=ProjectStatus.PENDING)
    model_path = Column(String, nullable=True)
    problem_type = Column(String, nullable=True)


class DataDictionary(Base):
    __tablename__ = "diccionario_datos"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("contexto_proyecto.id"))
    column_name = Column(String)
    user_description = Column(String)
    is_target = Column(Boolean, default=False)
    is_time_column = Column(Boolean, default=False)
    is_id_column = Column(Boolean, default=False)
