# Sala Inteligente: FastAPI e ESP32

## Situação da integração

O FastAPI serve o site, recebe telemetria validada do dispositivo e mantém uma fila de comandos com confirmação. O site consulta as leituras a cada segundo. A API já pode ser testada sem a placa.

A integração física ainda **não está concluída nem testada**. Não há sketch `.ino` no projeto e não foram informados os GPIOs. O contrato de estado atual também é legado: ele representa presença, horários e buzzer, e ainda não descreve diretamente todas as leituras do HC-SR04, LCD, RTC, LEDs e botões.

### Hardware informado

- ESP32 DevKit V1 com ESP-WROOM-32.
- Sensor ultrassônico HC-SR04.
- LCD 16x2 com interface I2C.
- RTC DS1307.
- Três LEDs: vermelho, amarelo e azul, com resistores de 220 ohms.
- Dois botões de alternativa quando o sensor ultrassônico falhar.

### Informações necessárias antes do firmware

- GPIOs `TRIG` e `ECHO` do HC-SR04.
- GPIOs `SDA` e `SCL`, endereço I2C do LCD e confirmação de como LCD e DS1307 estão ligados.
- GPIO de cada LED e o significado de cada cor.
- GPIO dos dois botões e o comportamento esperado de cada um.
- Confirmar se existe buzzer. O site/protocolo atual ainda tem controles `BUZ` e `ALARME`, mas esse componente não apareceu na lista informada.
- Sketch atual do ESP32, caso já exista; usá-lo evita reimplementar a lógica do circuito.

Não conecte sinais de 5 V diretamente aos GPIOs do ESP32. O pino `ECHO` do HC-SR04 e os pull-ups de módulos I2C podem operar em 5 V; confirme o módulo e use conversão de nível/divisor apropriado quando necessário.

## Instalação e execução

No PowerShell, na pasta do projeto:

```powershell
python -m pip install -r requirements.txt
```

Crie um token local para autenticar as chamadas do ESP32. Não o publique nem o envie no chat:

Use Python 3.10 ou superior. O token precisa ser o mesmo no servidor e no firmware; guarde-o localmente e não gere um novo a cada inicialização:

```powershell
$env:SALA_DEVICE_TOKEN = & python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Inicie o servidor aceitando conexões da rede local:

```powershell
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

- Site neste computador: <http://127.0.0.1:8000>
- Documentação interativa da API: <http://127.0.0.1:8000/docs>
- Outros dispositivos na mesma rede: use `http://IP-LOCAL-DO-COMPUTADOR:8000`.

O firewall do Windows pode pedir autorização para conexões privadas. Não configure encaminhamento de porta para a internet. O HTTP local não criptografa o token; use somente uma rede confiável.

## Rotas

| Método e rota | Uso |
|---|---|
| `GET /api/saude` | Verifica o servidor e informa se há estado recente do ESP32. |
| `GET /api/telemetria` | O site consulta as leituras e recebe `online: false` quando não há atualização nos últimos 5 segundos. |
| `POST /api/device/telemetria` | O ESP32 envia leituras JSON. Exige `Authorization: Bearer <SALA_DEVICE_TOKEN>`. |
| `GET /api/status` | Compatibilidade com o painel legado; responde `503` se não houver atualização nos últimos 5 segundos. |
| `POST /api/device/status` | Recebe o estado do protocolo legado. Exige token. |
| `POST /api/comando` | O site coloca um comando validado na fila e recebe `202 Accepted`. |
| `GET /api/device/commands/next` | O ESP32 consulta o comando mais antigo ainda pendente. Exige token. O mesmo comando permanece disponível até ser confirmado. |
| `POST /api/device/commands/ack` | O ESP32 confirma a execução do comando pelo seu `id`. Exige token. |

O comando permanece pendente até ser confirmado. A fila fica em memória e é perdida quando o servidor reinicia.

### Formato da telemetria física

O endpoint físico usa os nomes dos componentes informados, sem atribuir funções às cores dos LEDs ou aos botões:

```json
{
  "ultrassom_ok": true,
  "distancia_cm": 42.5,
  "rtc_ok": true,
  "hora_rtc": "13:15:00",
  "leds": {
    "vermelho": false,
    "amarelo": false,
    "azul": true
  },
  "botoes": {
    "botao_1": false,
    "botao_2": true
  }
}
```

Quando o HC-SR04 não produzir leitura válida, envie `ultrassom_ok: false` e `distancia_cm: null`. `true` nos estados dos LEDs significa aceso; `true` nos botões significa pressionado. Esses dados não determinam, por si só, a lógica de presença ou o comportamento de fallback.

`GET /api/telemetria` retorna um envelope com frescor da leitura, por exemplo:

```json
{
  "online": true,
  "recebido_em": "2026-11-27T01:09:11+00:00",
  "dados": {
    "ultrassom_ok": true,
    "distancia_cm": 42.5,
    "rtc_ok": true,
    "hora_rtc": "13:15:00",
    "leds": {
      "vermelho": false,
      "amarelo": false,
      "azul": true
    },
    "botoes": {
      "botao_1": false,
      "botao_2": true
    }
  }
}
```

## Contrato legado do site

O painel atual espera este formato de estado, com todos os campos:

```json
{
  "presenca": 1,
  "semMov": 4,
  "hora": 34210,
  "prox": 1190,
  "armado": 1,
  "buzina": 0,
  "ints": [540, 710, 880]
}
```

`hora` e `prox` são segundos; os valores de `ints` são minutos desde meia-noite. O modelo recusa campos extras, horários fora do intervalo, listas desordenadas e valores booleanos em campos inteiros.

Os comandos atualmente aceitos são `HORA=HH:MM:SS`, `INTS=HH:MM,...` (até seis horários), `ALARME=0|1`, `BUZ=0|1` e `STATUS`. A correspondência entre esses campos/comandos e os componentes físicos informados ainda precisa ser definida; em particular, não se deve tratar `buzina` como um LED sem confirmar essa decisão.

## Teste da API sem hardware

1. Inicie o servidor e abra `/docs`.
2. Em `POST /api/device/telemetria`, envie o JSON de telemetria acima e o header `Authorization: Bearer <seu token local>`.
3. Consulte `GET /api/telemetria`; `online` deve ficar `true`, e `/api/saude` deve informar `telemetria_online: true`.
4. Envie `{"cmd":"STATUS"}` em `POST /api/comando`.
5. Consulte `GET /api/device/commands/next` com o token; confirme o comando usando o `id` retornado em `POST /api/device/commands/ack`.

O corpo da confirmação é `{"id":"<id retornado pelo servidor>"}`. O token deve ser enviado no header `Authorization: Bearer ...` em todas as rotas `/api/device/...`.

Esse teste valida o servidor e o formato JSON, não o HC-SR04, LCD, RTC, LEDs, botões ou a conexão Wi-Fi física. O formato legado abaixo existe apenas para as partes antigas do painel:

## Critério para considerar a integração concluída

Depois de receber o sketch e os GPIOs, o firmware precisa ser adaptado e compilado para o ESP32. O teste físico deverá confirmar, na mesma rede Wi-Fi, envio periódico de leituras, atualização no painel, execução e confirmação de comandos, recuperação após queda da rede e rejeição de token inválido. Até esses testes ocorrerem, a integração com hardware permanece pendente.
