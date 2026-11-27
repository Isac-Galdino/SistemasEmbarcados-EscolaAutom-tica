from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from secrets import compare_digest
from threading import Lock
from time import monotonic
from uuid import uuid4
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


BASE_DIR = Path(__file__).resolve().parent
SITE_DIR = BASE_DIR / "meuSite"
DEVICE_TOKEN = os.environ.get("SALA_DEVICE_TOKEN", "").strip()
STATUS_TTL_SECONDS = 5
MAX_PENDING_COMMANDS = 100

app = FastAPI(title="Sala Inteligente API", version="1.0.0")


class EstadoPlaca(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    presenca: int = Field(ge=0, le=1)
    semMov: int = Field(ge=-1, le=86400)
    hora: int = Field(ge=-1, le=86399)
    prox: int = Field(ge=-1, le=86400)
    armado: int = Field(ge=0, le=1)
    buzina: int = Field(ge=0, le=1)
    ints: list[int] = Field(max_length=6)

    @field_validator("ints")
    @classmethod
    def validar_intervalos(cls, valores: list[int]) -> list[int]:
        if any(valor < 0 or valor >= 1440 for valor in valores):
            raise ValueError("Os intervalos devem ser minutos entre 0 e 1439")
        if valores != sorted(set(valores)):
            raise ValueError("Os intervalos devem ser únicos e estar em ordem")
        return valores


class EstadosLeds(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    vermelho: bool
    amarelo: bool
    azul: bool


class EstadosBotoes(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    botao_1: bool
    botao_2: bool


class Telemetria(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    ultrassom_ok: bool
    distancia_cm: float | None = Field(ge=0, le=500)
    rtc_ok: bool
    hora_rtc: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}:\d{2}$")
    leds: EstadosLeds
    botoes: EstadosBotoes

    @model_validator(mode="after")
    def validar_leituras(self):
        if self.ultrassom_ok and self.distancia_cm is None:
            raise ValueError("Informe distancia_cm quando ultrassom_ok for true")
        if self.rtc_ok and self.hora_rtc is None:
            raise ValueError("Informe hora_rtc quando rtc_ok for true")
        if self.hora_rtc is not None:
            hora, minuto, segundo = map(int, self.hora_rtc.split(":"))
            if hora >= 24 or minuto >= 60 or segundo >= 60:
                raise ValueError("hora_rtc deve ser um horário válido")
        return self


class RespostaTelemetria(BaseModel):
    online: bool
    recebido_em: str | None
    dados: Telemetria | None


class Comando(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    cmd: str = Field(min_length=1, max_length=64)

    @field_validator("cmd")
    @classmethod
    def validar_comando(cls, valor: str) -> str:
        if valor != valor.strip():
            raise ValueError("O comando não pode conter espaços externos")
        if valor in {"ALARME=0", "ALARME=1", "BUZ=0", "BUZ=1", "STATUS"}:
            return valor

        prefixo, separador, conteudo = valor.partition("=")
        if not separador:
            raise ValueError("Comando desconhecido")
        if prefixo == "HORA":
            partes = conteudo.split(":")
            if len(partes) == 3 and all(
                len(parte) == 2 and parte.isdigit() for parte in partes
            ):
                hora, minuto, segundo = map(int, partes)
                if hora < 24 and minuto < 60 and segundo < 60:
                    return valor
        elif prefixo == "INTS":
            if conteudo == "":
                return valor
            horarios = conteudo.split(",")
            minutos = []
            if len(horarios) <= 6:
                for horario in horarios:
                    partes = horario.split(":")
                    if len(partes) != 2 or not all(
                        len(parte) == 2 and parte.isdigit() for parte in partes
                    ):
                        break
                    hora, minuto = map(int, partes)
                    if hora >= 24 or minuto >= 60:
                        break
                    minutos.append(hora * 60 + minuto)
                else:
                    if minutos == sorted(set(minutos)):
                        return valor
        raise ValueError("Comando inválido")


class ConfirmacaoComando(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    id: str = Field(pattern=r"^[0-9a-f]{32}$")


estado_lock = Lock()
estado: EstadoPlaca | None = None
ultimo_status_monotonic: float | None = None
ultimo_status_iso: str | None = None
telemetria: Telemetria | None = None
ultima_telemetria_monotonic: float | None = None
ultima_telemetria_iso: str | None = None
comandos_pendentes: deque[dict[str, str]] = deque()


def autenticar_dispositivo(authorization: str | None = Header(default=None)) -> None:
    if len(DEVICE_TOKEN) < 32:
        raise HTTPException(
            status_code=503,
            detail="Configure SALA_DEVICE_TOKEN com pelo menos 32 caracteres",
        )
    esquema, separador, token = (authorization or "").partition(" ")
    if (
        not separador
        or esquema.lower() != "bearer"
        or not compare_digest(token, DEVICE_TOKEN)
    ):
        raise HTTPException(
            status_code=401,
            detail="Token do dispositivo inválido ou ausente",
            headers={"WWW-Authenticate": "Bearer"},
        )


@app.get("/api/saude")
def saude():
    with estado_lock:
        telemetria_online = (
            ultima_telemetria_monotonic is not None
            and monotonic() - ultima_telemetria_monotonic < STATUS_TTL_SECONDS
        )
        status_legado_online = (
            ultimo_status_monotonic is not None
            and monotonic() - ultimo_status_monotonic < STATUS_TTL_SECONDS
        )
        recebido_em = ultima_telemetria_iso
    return {
        "servico": "sala-inteligente",
        "status": "ok",
        "placa_online": telemetria_online or status_legado_online,
        "telemetria_online": telemetria_online,
        "ultimo_status": recebido_em,
        "autenticacao_dispositivo_configurada": len(DEVICE_TOKEN) >= 32,
    }


@app.get("/api/status", response_model=EstadoPlaca)
def obter_status():
    with estado_lock:
        if (
            estado is None
            or ultimo_status_monotonic is None
            or monotonic() - ultimo_status_monotonic >= STATUS_TTL_SECONDS
        ):
            raise HTTPException(
                status_code=503,
                detail="Aguardando dados recentes do ESP32",
            )
        return estado


@app.post("/api/device/status", dependencies=[Depends(autenticar_dispositivo)])
def receber_status(novo_estado: EstadoPlaca):
    global estado, ultimo_status_monotonic, ultimo_status_iso
    with estado_lock:
        estado = novo_estado
        ultimo_status_monotonic = monotonic()
        ultimo_status_iso = datetime.now(timezone.utc).isoformat()
        recebido_em = ultimo_status_iso
    return {"ok": True, "recebido_em": recebido_em}


@app.get("/api/telemetria", response_model=RespostaTelemetria)
def obter_telemetria():
    with estado_lock:
        online = (
            telemetria is not None
            and ultima_telemetria_monotonic is not None
            and monotonic() - ultima_telemetria_monotonic < STATUS_TTL_SECONDS
        )
        return {
            "online": online,
            "recebido_em": ultima_telemetria_iso,
            "dados": telemetria if online else None,
        }


@app.post("/api/device/telemetria", dependencies=[Depends(autenticar_dispositivo)])
def receber_telemetria(nova_telemetria: Telemetria):
    global telemetria, ultima_telemetria_monotonic, ultima_telemetria_iso
    with estado_lock:
        telemetria = nova_telemetria
        ultima_telemetria_monotonic = monotonic()
        ultima_telemetria_iso = datetime.now(timezone.utc).isoformat()
        recebido_em = ultima_telemetria_iso
    return {"ok": True, "recebido_em": recebido_em}


@app.post("/api/comando", status_code=202)
def enfileirar_comando(comando: Comando):
    with estado_lock:
        if len(comandos_pendentes) >= MAX_PENDING_COMMANDS:
            raise HTTPException(
                status_code=503,
                detail="Fila cheia; o ESP32 não confirmou os comandos pendentes",
            )
        item = {
            "id": uuid4().hex,
            "cmd": comando.cmd,
            "criado_em": datetime.now(timezone.utc).isoformat(),
        }
        comandos_pendentes.append(item)
    return {"ok": True, "status": "enfileirado", **item}


@app.get(
    "/api/device/commands/next",
    dependencies=[Depends(autenticar_dispositivo)],
)
def obter_proximo_comando():
    with estado_lock:
        item = comandos_pendentes[0] if comandos_pendentes else None
    return {"comando": item}


@app.post(
    "/api/device/commands/ack",
    dependencies=[Depends(autenticar_dispositivo)],
)
def confirmar_comando(confirmacao: ConfirmacaoComando):
    with estado_lock:
        if not comandos_pendentes:
            raise HTTPException(status_code=404, detail="Não há comando pendente")
        if comandos_pendentes[0]["id"] != confirmacao.id:
            raise HTTPException(
                status_code=409,
                detail="A confirmação não corresponde ao comando mais antigo",
            )
        removido = comandos_pendentes.popleft()
    return {"ok": True, "confirmado": removido["id"]}


@app.get("/", include_in_schema=False)
def pagina_inicial():
    return FileResponse(SITE_DIR / "index.html")


@app.get("/script.js", include_in_schema=False)
def script():
    return FileResponse(SITE_DIR / "script.js", media_type="text/javascript")


@app.get("/style.css", include_in_schema=False)
def estilos():
    return FileResponse(SITE_DIR / "style.css", media_type="text/css")


app.mount(
    "/fotos",
    StaticFiles(directory=BASE_DIR / "fotos"),
    name="fotos",
)
