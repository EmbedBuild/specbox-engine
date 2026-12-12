"""Tools para consultar Agent Skills disponibles en el engine."""

from pathlib import Path, PurePosixPath
from fastmcp import FastMCP

from ._safe_paths import child_within, file_within

#: Previews of supporting files (UC-15808): text formats, cut at this many characters with a mark.
_PREVIEW_SUFFIXES = (".md", ".json", ".yaml", ".yml")
_PREVIEW_CHARS = 2000
#: A file asked for with ``read_skill(file=…)`` comes whole up to this size.
_MAX_FILE_BYTES = 1_000_000
_SKIP_DIRS = {"__pycache__", "node_modules"}


def _skill_files(skill_dir: Path) -> list[str]:
    """Every file of a skill, relative to its folder with ``/``, subfolders included (UC-15808).

    Hidden files and folders, ``__pycache__`` and ``node_modules`` are left out, and so is anything
    whose real path leaves the skill folder (a symlink that points out).
    """
    base = skill_dir.resolve()
    found = []
    for f in skill_dir.rglob("*"):
        rel = f.relative_to(skill_dir)
        if any(part.startswith(".") or part in _SKIP_DIRS for part in rel.parts):
            continue
        try:
            if not f.is_file() or not f.resolve().is_relative_to(base):
                continue
        except (OSError, RuntimeError, ValueError):
            continue
        found.append(rel.as_posix())
    return sorted(found)


def _parse_frontmatter(content: str) -> dict:
    """Parse YAML frontmatter from a SKILL.md file."""
    if not content.startswith("---"):
        return {}
    parts = content.split("---", 2)
    if len(parts) < 3:
        return {}

    frontmatter = {}
    current_key = None
    for line in parts[1].strip().splitlines():
        stripped = line.strip()
        if ":" in stripped and not stripped.startswith("-") and not stripped.startswith(" "):
            key, _, value = stripped.partition(":")
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            current_key = key
            if value and value != ">":
                frontmatter[key] = value
            elif value == ">":
                frontmatter[key] = ""
        elif current_key and stripped and current_key in frontmatter:
            # Continuation of multi-line value
            frontmatter[current_key] = (frontmatter[current_key] + " " + stripped).strip()

    return frontmatter


def register_skill_tools(mcp: FastMCP, engine_path: Path):

    @mcp.tool
    def list_skills() -> list[dict]:
        """List all Agent Skills available in the engine with their metadata.
        Returns skill name, description, context mode (fork/direct), agent type,
        allowed tools, and supporting files count.
        Use to discover what capabilities the engine provides."""
        skills_dir = engine_path / ".claude" / "skills"
        if not skills_dir.exists():
            return []

        skills = []
        for skill_dir in sorted(skills_dir.iterdir()):
            if not skill_dir.is_dir():
                continue
            skill_md = skill_dir / "SKILL.md"
            if not skill_md.exists():
                continue

            content = skill_md.read_text(encoding="utf-8")
            fm = _parse_frontmatter(content)

            supporting_files = [f.name for f in skill_dir.iterdir() if f.name != "SKILL.md"]

            skills.append({
                "name": fm.get("name", skill_dir.name),
                "description": fm.get("description", "No description")[:200],
                "context": fm.get("context", "direct"),
                "agent": fm.get("agent", "none"),
                "allowed_tools": fm.get("allowed-tools", "all"),
                "disable_model_invocation": fm.get("disable-model-invocation", "false"),
                "supporting_files": supporting_files,
                "path": str(skill_dir),
            })
        return skills

    @mcp.tool
    def read_skill(skill_name: str, file: str = "") -> dict:
        """Read the full content and metadata of a specific Agent Skill.
        Args:
            skill_name: Name of the skill (directory name or name from frontmatter).
            file: Optional. A file of the skill relative to its folder (e.g. "reference/fases.md"):
                returns that file whole instead of the skill.
        Returns frontmatter fields, full SKILL.md content, the list of its reference files
        (reference/) and previews of its supporting files (subfolders included); a preview
        cut at 2,000 characters ends with its full size and the `file` to ask for.
        Use when you need the detailed instructions of how a skill works."""
        skills_dir = engine_path / ".claude" / "skills"
        skill_dir = child_within(skills_dir, skill_name)

        if skill_dir is None or not skill_dir.exists():
            matches = [d for d in skills_dir.iterdir() if d.is_dir() and skill_name.lower() in d.name.lower()]
            if matches:
                skill_dir = matches[0]
            else:
                available = [d.name for d in skills_dir.iterdir() if d.is_dir()]
                return {"error": f"Skill '{skill_name}' not found", "available": available}

        skill_md = skill_dir / "SKILL.md"
        if not skill_md.exists():
            return {"error": f"SKILL.md not found in {skill_dir.name}"}

        content = skill_md.read_text(encoding="utf-8")
        fm = _parse_frontmatter(content)
        name = fm.get("name", skill_dir.name)
        files = _skill_files(skill_dir)

        if file:
            # UC-15808: one file of the skill, whole.
            target = file_within(skill_dir, file)
            if target is None or not target.is_file():
                return {"error": f"File '{file}' not found in skill {skill_dir.name}", "available": files}
            if target.stat().st_size > _MAX_FILE_BYTES:
                return {"error": f"File '{file}' is larger than {_MAX_FILE_BYTES} bytes", "available": files}
            try:
                text = target.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                return {"error": f"File '{file}' is not a text file", "available": files}
            return {"name": name, "file": file, "size": len(text), "content": text}

        supporting = {}
        for rel in files:
            if rel == "SKILL.md" or PurePosixPath(rel).suffix not in _PREVIEW_SUFFIXES:
                continue
            try:
                text = (skill_dir / rel).read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                supporting[rel] = "(could not read)"
                continue
            if len(text) > _PREVIEW_CHARS:
                # UC-15808 AC-02: a cut preview says so, with the full size and how to ask for it.
                text = text[:_PREVIEW_CHARS] + f'\n[… cortado: {len(text)} caracteres; pide file="{rel}"]'
            supporting[rel] = text

        return {
            "name": name,
            "frontmatter": fm,
            "content": content,
            "reference_files": [rel for rel in files if rel.startswith("reference/")],
            "supporting_files": supporting,
        }
