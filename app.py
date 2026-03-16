import json
import os
from pathlib import Path
from datetime import datetime
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.requests import Request
import httpx
import asyncio

app = FastAPI()

# Paths
APP_DIR = Path(__file__).parent
TEMPLATES_DIR = APP_DIR / "templates"
STATIC_DIR = APP_DIR / "static"
CONFIG_DIR = APP_DIR / "config"
PROMPTS_FILE = CONFIG_DIR / "prompts.json"

# Setup templating and static files
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Ollama base URL
OLLAMA_BASE = "http://localhost:11434"

# Obsidian vaults detection
def get_obsidian_vaults():
    """Detect available Obsidian vaults by looking for .obsidian folder"""
    vaults = []
    documents = Path.home() / "Documents"

    if not documents.exists():
        return vaults

    # Scan Documents for any folder containing .obsidian
    try:
        for item in documents.iterdir():
            if item.is_dir():
                obsidian_config = item / ".obsidian"
                if obsidian_config.exists():
                    vaults.append({
                        "name": item.name,
                        "path": str(item)
                    })
    except PermissionError:
        pass

    return sorted(vaults, key=lambda x: x['name'])

# Helper: load prompts
def load_prompts():
    if PROMPTS_FILE.exists():
        with open(PROMPTS_FILE, 'r') as f:
            return json.load(f)
    return []

# Helper: save prompts
def save_prompts(prompts):
    with open(PROMPTS_FILE, 'w') as f:
        json.dump(prompts, f, indent=2)

@app.get("/")
async def read_root(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})

@app.get("/api/vaults")
async def get_vaults():
    """Get list of available Obsidian vaults"""
    vaults = get_obsidian_vaults()
    return {"vaults": vaults}

@app.get("/api/vaults/folders")
async def get_vault_folders(vault_path: str):
    """Get folder structure of a vault"""
    try:
        vault = Path(vault_path)
        if not vault.exists() or not (vault / ".obsidian").exists():
            raise HTTPException(status_code=404, detail="Vault not found")

        folders = [{"name": "Root", "path": ""}]

        # Scan for subdirectories (max 2 levels deep for simplicity)
        for item in sorted(vault.iterdir()):
            if item.is_dir() and not item.name.startswith('.'):
                folders.append({
                    "name": item.name,
                    "path": item.name
                })
                # Add subfolders
                try:
                    for subitem in sorted(item.iterdir()):
                        if subitem.is_dir() and not subitem.name.startswith('.'):
                            folders.append({
                                "name": f"  {item.name}/{subitem.name}",
                                "path": f"{item.name}/{subitem.name}"
                            })
                except PermissionError:
                    pass

        return {"folders": folders}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/save-to-vault")
async def save_to_vault(request: Request):
    """Save markdown content to an Obsidian vault"""
    data = await request.json()
    content = data.get("content", "")
    vault_path = data.get("vault_path", "")
    folder_path = data.get("folder_path", "")
    filename = data.get("filename", "note.md")

    if not vault_path or not content:
        raise HTTPException(status_code=400, detail="Missing vault path or content")

    try:
        vault = Path(vault_path)
        if not vault.exists():
            raise HTTPException(status_code=404, detail="Vault not found")

        # Determine target directory
        if folder_path:
            target_dir = vault / folder_path
        else:
            target_dir = vault

        # Create directories if needed
        target_dir.mkdir(parents=True, exist_ok=True)

        # Save file
        file_path = target_dir / filename
        with open(file_path, 'w') as f:
            f.write(content)

        return {"success": True, "path": str(file_path)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/models")
async def get_models():
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            resp = await client.get(f"{OLLAMA_BASE}/api/tags")
            if resp.status_code == 200:
                data = resp.json()
                models = [m["name"] for m in data.get("models", [])]
                return {"models": models}
            else:
                return {"models": []}
    except Exception:
        raise HTTPException(status_code=503, detail="Ollama not reachable")

@app.get("/api/prompts")
async def get_prompts():
    return load_prompts()

@app.post("/api/prompts")
async def add_prompt(item: dict):
    prompts = load_prompts()
    # Generate simple ID from name if not provided
    item_id = item.get("id") or item.get("name", "").lower().replace(" ", "_")
    item["id"] = item_id
    item.setdefault("status", "active")
    prompts.append(item)
    save_prompts(prompts)
    return item

@app.put("/api/prompts/{prompt_id}")
async def update_prompt(prompt_id: str, item: dict):
    prompts = load_prompts()
    for i, p in enumerate(prompts):
        if p["id"] == prompt_id:
            prompts[i].update(item)
            save_prompts(prompts)
            return prompts[i]
    raise HTTPException(status_code=404, detail="Prompt not found")

@app.delete("/api/prompts/{prompt_id}")
async def delete_prompt(prompt_id: str):
    prompts = load_prompts()
    prompts = [p for p in prompts if p["id"] != prompt_id]
    save_prompts(prompts)
    return {"deleted": prompt_id}

@app.post("/api/analyze")
async def analyze(request: Request):
    data = await request.json()
    content = data.get("content", "")
    model = data.get("model", "")
    mode_id = data.get("mode_id", "")
    system_prompt = data.get("system_prompt", "")

    if not model:
        raise HTTPException(status_code=400, detail="No model selected")

    # If system_prompt is provided directly, use it (for bulk summary)
    if not system_prompt:
        # Find the prompt by mode_id
        prompts = load_prompts()
        for p in prompts:
            if p["id"] == mode_id:
                system_prompt = p.get("prompt", "")
                break

    if not system_prompt:
        raise HTTPException(status_code=400, detail="No mode selected")

    # Build the analysis request
    user_message = f"{system_prompt}\n\n{content}"

    async def generate():
        try:
            async with httpx.AsyncClient(timeout=300) as client:
                async with client.stream(
                    "POST",
                    f"{OLLAMA_BASE}/api/chat",
                    json={
                        "model": model,
                        "messages": [{"role": "user", "content": user_message}],
                        "stream": True
                    }
                ) as resp:
                    if resp.status_code != 200:
                        yield f"data: ERROR: {resp.status_code}\n\n"
                        return

                    async for line in resp.aiter_lines():
                        if line:
                            try:
                                chunk = json.loads(line)
                                msg_content = chunk.get("message", {}).get("content", "")
                                if msg_content:
                                    # Escape newlines for SSE
                                    escaped = msg_content.replace("\n", "\\n")
                                    yield f"data: {escaped}\n\n"
                            except json.JSONDecodeError:
                                pass
        except Exception as e:
            yield f"data: ERROR: {str(e)}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")
