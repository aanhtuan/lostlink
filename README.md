# LostLink

LostLink is a lost-and-found app for the web, Android, and iOS. Post a lost or found item, send a claim, and arrange a handover.

## Features

### Users

- Create an account, verify your email, or reset your password.
- Post, edit, or archive a lost or found report. Add up to three photos and cover QR codes, ID numbers, or email addresses before posting.
- **My posts** shows requests that need attention, claim status, and suggestions for each report. If you find your own item, you can close the search and keep the report.
- Search by keyword, filter, photo, or description. In Đà Nẵng, you can also search near places you visited.
- Claim a found item or reply to a lost report. Once the request is approved, both people can chat, arrange a meeting, and share contact details if the other person agrees.
- Confirm the handover after giving back the item. If you haven't received it, report the issue from **Notifications**.

### Admins (web)

- Review reports and open cases. Record a reason when hiding or restoring a report.
- Handle complaints, disputes, and appeals. Decisions are recorded in the audit log.
- Only the two people involved can see ownership evidence, private messages, and the exact meeting location.

## Tech stack

| Part                          | Tools                                                                       |
| ----------------------------- | --------------------------------------------------------------------------- |
| App                           | Expo SDK 58, Expo Router, React Native, TypeScript                          |
| Backend                       | Python 3.12, FastAPI, Uvicorn                                               |
| Database, sign-in, and photos | Supabase, PostgreSQL, Storage, Realtime; local Supabase runs in Docker      |
| Photo and description search  | [SigLIP2](https://huggingface.co/google/siglip2-base-patch16-224), pgvector |
| Journey notes                 | Qwen 2.5 1.5B (optional)                                                    |
| Maps and routing              | OpenStreetMap, Leaflet, Photon, Valhalla, PostGIS                           |
| Tests                         | Playwright, pytest                                                          |

## Try it in Expo Go

Install [Expo Go for SDK 58](https://expo.dev/go). On Android, scan the code in Expo Go. On iOS, scan it with the Camera app and open the link in Expo Go.

|                                          Android                                           |                                        iOS                                         |
| :----------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------: |
| <img src="docs/assets/expo-go-android.png" width="200" alt="LostLink QR code for Android"> | <img src="docs/assets/expo-go-ios.png" width="200" alt="LostLink QR code for iOS"> |

The QR codes open the [Expo demo](https://expo.dev/accounts/atuna132/projects/lostlink-demo/updates/91722ed4-5d80-4fe5-bed3-017168e9e1d6) with sample data. To try sign-in, chat, and search against your own database, follow the setup below.

## Run locally

You need Git, Node.js 22 or later, npm, Docker running, Python 3.12, and [uv](https://docs.astral.sh/uv/getting-started/installation/).

### 1. Start Supabase in Docker

```bash
git clone https://github.com/aanhtuan/lostlink.git
cd lostlink
npm ci
npm run db:start
```

`npm run db:start` uses the Supabase CLI to start the containers. The Supabase API listens on port `56321` and PostgreSQL on `56322`. Check the [local inbox](http://127.0.0.1:56324) for verification and password reset emails.

For a fresh setup, run:

```bash
python3 scripts/configure_local.py
uv sync --project services/ai --locked
uv run --project services/ai python scripts/seed_demo.py
```

The test accounts are listed in `artifacts/local-demo.json`. Keep a copy of any existing `.env` settings: `configure_local.py` overwrites the app and backend environment files. See the [app settings](apps/mobile/.env.example) and [backend settings](services/ai/.env.example). Keep the database password and service role key on the backend.

To inspect the database:

```bash
docker exec -it -u postgres supabase_db_lostlink psql -d postgres
```

Type `\dt public.*` to list tables and `\q` to quit.

### 2. Start the backend

From the repository root, open a separate terminal:

```bash
cd services/ai
WORKER_ENABLED=true uv run uvicorn lostlink_ai.main:app --host 127.0.0.1 --port 8008 --no-access-log
```

Check [127.0.0.1:8008/health](http://127.0.0.1:8008/health).

If Qwen 2.5 1.5B is already running in Docker on port `11439`, add these settings to `services/ai/.env` and restart the backend:

```dotenv
JOURNEY_LLM_URL=http://127.0.0.1:11439/v1/chat/completions
JOURNEY_LLM_MODEL=qwen2.5-1.5b-instruct
JOURNEY_LLM_API_KEY=
```

For another model server, change the URL and model name. The server must support OpenAI Chat Completions and return JSON. Add a key if the server requires one. Without Qwen, LostLink can still extract keywords, and you can enter the details by hand. See [journey settings and what gets sent to the model server](docs/journey-search.md).

### 3. Start the app

From the repository root:

```bash
npm run web -w apps/mobile -- --port 8081
```

Open [localhost:8081](http://localhost:8081) and sign in with a test account.

To run on a phone, connect it to the same Wi-Fi as the computer. In `apps/mobile/.env`, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_API_URL` to your computer's LAN address, keeping their respective ports. Restart the backend with `--host 0.0.0.0`, then run `npm run start -w apps/mobile -- --lan` and scan the QR code in the terminal. See the [Expo Go, APK, and testing guide](docs/runbook.md).

## Test the API with Swagger or Postman

- **Swagger:** open [127.0.0.1:8008/docs](http://127.0.0.1:8008/docs) while the backend is running.
- **Postman:** choose **Import** and enter `http://127.0.0.1:8008/openapi.json`. Start with `GET /health`. For endpoints that require sign-in, choose **Bearer Token** and enter the test account's access token.
- [API and Supabase RPC reference](specs/001-lostlink-mvp/contracts/api.md).

## User guide

### Post and return an item

1. Choose **Post a Report** (_Đăng tin mới_), then **I lost an item** or **I found an item**. For a found item, use **Pin location** (_Ghim vị trí_) if you know where you found it.
2. Use two test accounts. One sends a request; the person who posted the report reviews the private details and approves it. Check the evidence and arrange a meeting in chat.
3. After giving back the item, select **Confirm item handed over** (_Xác nhận đã giao đồ_). If you haven't received the item, you can report it in **Notifications** (_Thông báo_).

### Search when you don't remember the route

Open **Discover → Search by journey** (_Khám phá → Tìm theo hành trình_). Select **Extract suggestions** (_Tách lời kể_), check the item, stops, and date, then search. You can also enter these details by hand.

| What you remember                              | How to search                                                                                                                                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One landmark, such as Cầu Rồng (Dragon Bridge) | Search within **300 m**, then widen to **500 m**, **1 km**, or **2 km**.                                                                                                                                                                                |
| Two or three stops                             | On the web, choose **Draw route** (_Vẽ tuyến đường_). Search within **150 m** of the route, then widen to **300 m**, **1 km**, or **2 km**. If the map offers another route, turn on **I don't remember the exact route** (_Không nhớ rõ đường đã đi_). |

A pinned report can turn up even if the finder entered a different street name. Reports without pins appear in a separate group.

**Screenshots from a 375 px web test:** both cases used Qwen and sample reports. The alternate-route test used fixed routes. Landmark search and the 1 km range shown here were tested locally and aren't in the Expo QR demo.

|                                                    Search around Cầu Rồng                                                     |                                              Search along an alternate route                                              |
| :---------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/assets/journey-landmark-1km.png" width="280" alt="Landmark search results around Cầu Rồng on a narrow screen"> | <img src="docs/assets/journey-alternate-1km.png" width="280" alt="A power bank report within 1 km of an alternate route"> |
|                             Widening from 500 m to 1 km found an earbud report across the bridge.                             |         Searching alternate routes found a report near Xô Viết Nghệ Tĩnh. Widening to 1 km found one more report.         |

See the [journey search guide](docs/journey-search.md), [demo walkthrough](docs/demo-script.md), and [test results](docs/verification.md).
