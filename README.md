# 눈치톡
친구 2–8명과 Gemini 한 명이 같은 채팅방에서 익명으로 대화하는 추리 게임입니다. 방장이 시작하면 별명이 무작위로 배정됩니다. 3분간 대화한 뒤 45초 동안 한 표씩 행사합니다. AI가 단독 최다 득표를 받으면 사람이 승리합니다. 동점이나 무득표면 AI가 승리합니다.

## 내 컴퓨터에서 실행
Node.js 24가 필요합니다. 외부 npm 패키지 설치는 필요 없습니다.

1. 프로젝트 폴더에서 `.env.example`을 `.env`로 복사합니다.
2. `GEMINI_API_KEY`에 Google AI Studio의 API 키를 입력합니다. `GEMINI_MODEL`에는 해당 계정이 generateContent로 사용할 수 있는 모델 ID를 넣습니다.
3. `npm start`를 실행하고 [로컬 게임](http://localhost:3000)을 엽니다. 로컬 실행은 메모리에 방을 보관하므로 Redis 없이 테스트할 수 있습니다. 서버를 종료하면 방도 지워집니다.
4. 한 컴퓨터에서 두 명으로 테스트하려면 일반 창과 시크릿 창에서 같은 방에 입장합니다. 각 창에서 열린 탭을 새로 고쳐도 세션이 유지됩니다.

## GitHub 및 Vercel 배포
1. GitHub 저장소의 루트에 이 프로젝트를 올립니다. 루트에 package.json, public, api, lib, vercel.json이 함께 있어야 합니다. 실제 키는 .env에만 보관합니다.
2. Vercel에서 **Add New → Project**를 선택해 GitHub 저장소를 가져옵니다. Framework Preset은 **Other**, Root Directory는 프로젝트 루트입니다. 출력 디렉터리 public은 vercel.json에 지정돼 있습니다.
3. Upstash Redis 데이터베이스를 만들고 REST URL과 쓰기 가능한 REST Token을 확인합니다.
4. Vercel 프로젝트의 **Environment Variables**에서 아래 값을 설정하고 배포합니다. 이미 배포했다면 환경 변수 저장 후 다시 배포합니다.

| 변수 | 값 |
| --- | --- |
| GEMINI_API_KEY | Google AI Studio에서 발급한 서버 키 |
| GEMINI_MODEL | 선택 사항. 기본값은 gemini-3.5-flash-lite |
| UPSTASH_REDIS_REST_URL | Upstash Redis의 HTTPS REST URL |
| UPSTASH_REDIS_REST_TOKEN | 해당 데이터베이스의 쓰기 가능한 REST Token |

5. 배포 URL에서 방을 만들고 오른쪽 위 코드를 눌러 초대 링크를 복사합니다. 친구가 링크에서 **참가**를 누르면 방장이 게임을 시작할 수 있습니다.

Vercel에서는 모든 함수 인스턴스가 같은 Redis를 사용합니다. 방 데이터는 마지막 변경 후 2시간 뒤 만료됩니다. 브라우저는 약 1.8초마다 방 상태를 확인하며, AI 차례가 되면 서버가 최근 메시지 최대 16개를 Gemini로 보냅니다. 사용량은 연결한 Redis와 Gemini 계정에 집계됩니다.

## 검증
`npm test`는 두 사람의 입장부터 결과 공개와 재시작까지 확인합니다. 테스트에서는 Gemini 응답을 대체하므로 실제 키와 요금이 필요 없습니다.

[Gemini 문서](https://ai.google.dev/gemini-api/docs/text-generation) · [Upstash REST API](https://upstash.com/docs/redis/features/restapi) · [Vercel Git 배포](https://vercel.com/docs/deployments/git)

