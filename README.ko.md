<p align="center">
  <img src="docs/assets/icon.svg" alt="" width="96" height="96">
</p>

<h1 align="center">TimeTree MCP</h1>

<p align="center">
  Claude, Codex, Cursor 같은 MCP 클라이언트에서 TimeTree 캘린더와 대화합니다.
</p>

<p align="center">
  <a href="https://github.com/ODU33104/TimeTree-MCP/actions/workflows/ci.yml"><img src="https://github.com/ODU33104/TimeTree-MCP/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/ODU33104/TimeTree-MCP/releases"><img src="https://img.shields.io/github/v/release/ODU33104/TimeTree-MCP?label=release" alt="최신 릴리스"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.de.md">Deutsch</a> · <a href="README.zh-Hant.md">繁體中文</a> · <a href="README.fr.md">Français</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.zh-Hans.md">简体中文</a> · <a href="README.it.md">Italiano</a> · <a href="README.th.md">ไทย</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.ms.md">Bahasa Melayu</a>
</p>

> [!NOTE]
> 개인 사용을 위한 비공식 프로젝트입니다. TimeTree, Inc.와 관련이 없으며 TimeTree의 승인이나 지원을 받지 않았습니다. TimeTree 웹 앱의 비공개 엔드포인트를 사용하므로 언제든 동작이 바뀔 수 있습니다. 자세한 내용은 [DISCLAIMER.md](DISCLAIMER.md)를 참고하십시오.
>
> 이 저장소는 [ehs208/TimeTree-MCP](https://github.com/ehs208/TimeTree-MCP) (MIT)의 독립 포크로, 여기에서 관리합니다. TimeTree 비밀번호를 AI 대화에 붙여넣지 마세요. MCP 클라이언트의 환경 설정에만 입력합니다.

AI 어시스턴트에게 이렇게 물어보면 됩니다.

- "이번 주 가족 캘린더 정리해줘. 겹치는 일정 있어?"
- "마지막으로 치과 간 게 언제였지?"
- "토요일 저녁 7시에 가족 캘린더에 저녁 약속 추가해줘."
- "이 여행 계획을 일정이랑 준비물 메모로 만들어줘."
- "오늘 누가 캘린더에서 뭘 바꿨어?"

<p align="center">
  <img src="docs/assets/demo-ko.gif" alt="Claude Desktop이 TimeTree 캘린더의 한 주 일정을 정리하고 겹치는 일정을 알려준 뒤, 일정을 옮기고 새 일정을 추가하는 예시" width="760">
</p>

## 할 수 있는 일

- **캘린더를 읽습니다.** 날짜, 키워드, 라벨로 일정을 거르고, 반복 일정은 실제 날짜로 펼쳐서 보여줍니다.
- **여러 캘린더를 가로질러 봅니다.** 최대 다섯 개의 캘린더를 한 번에 검색하고, 빈 시간을 찾고, 겹치는 일정을 찾아냅니다. 이 세 도구는 읽기 전용입니다.
- **댓글 이미지를 읽습니다.** 무료 회원이 올린 이미지를 포함해 일정 댓글에 첨부된 이미지를 AI 클라이언트에 전달합니다.
- **요청하면 바꿉니다.** 일정, 메모, 댓글을 만들고 고치고 복사하고 지우며, 라벨 이름과 색도 바꿉니다. 반복 일정은 한 회차만, 또는 그 회차부터 이후 전부를 고치거나 지울 수 있습니다.
- **가상 멤버를 관리합니다.** 아이나 반려동물처럼 TimeTree 계정이 없는 멤버를 추가하고 고치고 지웁니다.
- **변경 사항을 알려줍니다.** 특정 시점 이후 바뀐 일정과 최근에 누가 무엇을 바꿨는지 확인합니다.
- **맥락을 압니다.** 캘린더 멤버와 국가별 공휴일을 조회합니다.
- **내 컴퓨터에서 실행됩니다.** 이메일과 비밀번호는 TimeTree에만 전송하고, 세션은 메모리에만 둡니다.

## 범위와 한계

- **v0.9.0의 도구는 33개.** [툴](#툴)을 참고하세요. 메모와 일정의 체크리스트 항목은 읽고 쓸 수 있지만, 항목 하나만 체크하는 도구는 없습니다. 참석 관련 필드는 RSVP 동작으로 제공하지 않습니다.
- **읽기 전용 모드.** stdio에서는 기본적으로 쓰기 도구도 사용할 수 있습니다. 읽기 전용 도구 16개만 목록에 나오고 허용되게 하려면, Claude Desktop 확장 프로그램에서는 설정의 "읽기 전용으로 사용 (Read-only mode)"을 체크하고, git clone에서는 MCP `env`에 `TIMETREE_READ_ONLY=true`를 설정합니다.
- **로컬 전용.** 서버는 내 컴퓨터에서 stdio로 실행됩니다. 호스팅 또는 원격 서비스는 없으며, 이 저장소의 원격 접속용 코드는 서버 없이 보안 규칙만 모아 둔 것입니다. ChatGPT 모바일 앱에서의 연결은 테스트하지 않았습니다.
- **미지원.** 사진·파일 업로드, 앨범, RSVP, 프리미엄 첨부, 캘린더 양방향 동기화.
- **미검증.** 자동 테스트 밖의 시간대·서머타임 경계 사례와 모든 TimeTree 앱 기능. 호환성은 TimeTree의 비공개 엔드포인트와 MCP 클라이언트에 따라 달라집니다.
- **언어.** 영어·일본어·한국어는 상세 안내서입니다. 나머지 10개 언어는 짧은 빠른 시작 요약입니다.

일정 이동 시뮬레이션, `.ics` 내보내기, 중복 일정 방지 같은 계획 중인 기능은 시제품이며 이번 릴리스에 포함되지 않습니다.

## 설치

### Claude Desktop (macOS, Windows): 원클릭 확장 프로그램

1. [최신 릴리스](https://github.com/ODU33104/TimeTree-MCP/releases)에서 `timetree-mcp-<버전>.mcpb`를 내려받습니다.
2. 파일을 엽니다. Claude Desktop에 설치 창이 뜹니다.
3. TimeTree 이메일과 비밀번호를 입력하고 확장 프로그램을 켭니다.

Git, Node.js 설치나 설정 파일 편집이 필요 없습니다. macOS와 Windows용 Claude Desktop에 들어 있는 Node.js로 실행됩니다.

### Claude Code (clone 없이)

Node.js 22 이상과 Git이 필요합니다. GitHub 릴리스 태그 `v0.9.0`을 바로 설치합니다.

```bash
claude mcp add --scope user timetree -e TIMETREE_EMAIL=your-email@example.com -e TIMETREE_PASSWORD=your-password -e TIMETREE_INSTALL_SOURCE=npx -- npx -y github:ODU33104/TimeTree-MCP#v0.9.0
```

처음 시작할 때는 서버를 빌드하느라 몇 분 걸릴 수 있으므로, Claude Code를 시작할 때 `MCP_TIMEOUT`(밀리초)을 넉넉하게 설정하세요. 이 명령은 비밀번호가 Claude 설정 파일에 평문으로 남습니다. 남기지 않는 방법과 Windows PowerShell·macOS/Linux용 명령: [docs/MCP_CLIENTS.md](docs/MCP_CLIENTS.md)

### Claude Code, Codex, Cursor 등 다른 클라이언트

Node.js 22 이상과 Git이 필요합니다.

**코딩 에이전트에게 맡기기.** Claude Code, Codex 같은 에이전트에 아래 내용을 붙여넣습니다.

> `https://github.com/ODU33104/TimeTree-MCP`를 클론하고, 클론한 디렉토리 안에서 `npm ci && npm run build`를 실행한 뒤, 내 MCP 클라이언트에 `timetree` 서버를 추가해줘. 실행 명령은 `node /absolute/path/to/TimeTree-MCP/dist/index.js` 형태로 실제 clone 경로를 사용하고, `TIMETREE_EMAIL`과 `TIMETREE_PASSWORD`는 MCP 클라이언트의 환경변수 설정에만 저장하며 절대 코드나 로그에 직접 쓰지 마.

**설치 스크립트 실행.** 클론과 빌드를 하고 클라이언트별 설정 예시를 출력합니다.

```bash
curl -fsSL https://raw.githubusercontent.com/ODU33104/TimeTree-MCP/main/TimeTree-MCP-install.sh | bash
```

<details>
<summary>수동 설치</summary>

```bash
git clone https://github.com/ODU33104/TimeTree-MCP.git
cd TimeTree-MCP
npm ci
npm run build
```

먼저 브라우저에서 한 번만 로그인합니다(Google 캘린더 OAuth와 같은 흐름). 세션 쿠키만 `~/.config/timetree-mcp/session.json`(권한 600)에 저장되고 비밀번호는 저장되지 않습니다.

```bash
node dist/index.js login
```

서버가 VM이나 클라우드처럼 브라우저로 열 수 없는 곳에 있으면 원격 로그인을 사용합니다. `login --remote-init`이 단독으로 동작하는 로그인 페이지(HTML 파일 하나, 네트워크 통신 없음)를 만들면, 휴대폰이나 PC에서 열어 입력하고 암호화된 코드만 붙여넣어 `login --remote-complete`(코드는 표준 입력)로 완료합니다. 비밀번호가 평문으로 전송되지 않으며 코드는 30분 후 만료됩니다.

그다음 MCP 클라이언트에 서버를 추가합니다. 설정에 이메일이나 비밀번호는 필요 없습니다. macOS의 Claude Desktop 예시입니다(`~/Library/Application Support/Claude/claude_desktop_config.json`).

```json
{
  "mcpServers": {
    "timetree": {
      "command": "node",
      "args": ["/absolute/path/to/TimeTree-MCP/dist/index.js"]
    }
  }
}
```

GUI 클라이언트가 `node`를 찾지 못하면 `command -v node`로 나온 절대 경로를 `command`에 넣습니다.

</details>

클라이언트별 설정(Claude Code, Codex, Cursor, Windsurf, VS Code, Antigravity 등): [docs/MCP_CLIENTS.md](docs/MCP_CLIENTS.md)

Muse(Meta의 개인 에이전트)에 설치하는 경우 [docs/muse-setup.md](docs/muse-setup.md)를 끝까지 실행하세요. 커넥터 등록(`node scripts/setup-muse-connector.mjs`)까지 포함합니다. clone만으로는 커넥터가 등록되지 않아 정기 확인이 조용히 실패합니다. 다른 사람에게 소개할 때는 원격 로그인이 포함된 브랜치/릴리스 URL을 전달하세요.

이 프로젝트는 npm에 배포하지 않습니다. GitHub 릴리스나 이 레포 clone으로 설치합니다. 서버가 TimeTree 비밀번호를 다루므로, 스크립트는 실행하기 전에 반드시 내용을 읽어 보세요.

## 업데이트

새 버전이 나오면 서버가 툴 응답에 안내를 한 번 덧붙여서 어시스턴트가 알려줄 수 있게 합니다. 끄려면 MCP `env`에 `TIMETREE_UPDATE_CHECK=false`를 설정합니다.

- **Claude Desktop 확장 프로그램:** [최신 릴리스](https://github.com/ODU33104/TimeTree-MCP/releases)에서 새 `.mcpb`를 내려받아 엽니다.
- **Git clone:** 설치 폴더에서 `git pull origin main && npm ci && npm run build`를 실행하고 MCP 클라이언트를 재시작합니다.

자세한 방법: [docs/UPDATING.md](docs/UPDATING.md). 변경 내역: [CHANGELOG.md](CHANGELOG.md).

## 툴

| 영역 | 툴 |
|---|---|
| 캘린더 | `list_calendars`, `create_calendar`, `get_current_user` |
| 일정 | `get_events`, `get_updated_events`, `create_event`, `update_event`, `delete_event`, `copy_event` |
| 여러 캘린더 읽기 | `search_events_across_calendars`, `find_available_slots`, `detect_event_conflicts` (읽기 전용) |
| 반복 일정 | `update_event_occurrence`, `delete_event_occurrence` |
| 메모 | `list_memos`, `create_memo`, `update_memo`, `delete_memo` |
| 댓글 | `list_event_comments`, `get_event_comment_image`, `add_event_comment`, `update_event_comment`, `delete_event_comment` |
| 라벨과 멤버 | `get_calendar_labels`, `update_calendar_labels`, `get_calendar_members`, `get_calendar_virtual_members`, `create_virtual_member`, `update_virtual_member`, `delete_virtual_member` |
| 진단 | `check_connection` (읽기 전용) |
| 기타 | `get_holidays`, `get_recent_activity` |

`create_calendar`에는 이름(1~20자)과 명시적인 용도가 필수입니다. 멤버를 초대하지 않으며 시간 초과나 서버 오류는 재시도하지 않습니다.
생성 응답을 검증할 수 없으면 다시 시도하기 전에 기존 캘린더를 확인하세요.

`list_event_comments`는 첨부 이미지 정보도 반환합니다. `get_event_comment_image`로 한 장씩 가져와 stdio를 통해 MCP 표준 이미지 데이터로 전달합니다. 클라이언트가 도구의 이미지 응답을 지원해야 합니다. JPEG·PNG·GIF·WebP, 최대 5 MiB를 지원하며 이미지는 메모리에만 두고 디스크에 저장하지 않습니다. 일정에 직접 첨부된 프리미엄 파일과 이미지 업로드는 지원하지 않습니다.

파라미터와 사용 예시: [COMMANDS.md](COMMANDS.md)

## 개인정보와 보안

- 이메일과 비밀번호는 MCP 클라이언트 설정이나 Claude Desktop 확장 프로그램 설정에만 저장되고, TimeTree에만 전송됩니다.
- 세션 쿠키와 CSRF 토큰은 메모리에만 두고 디스크에 쓰지 않습니다.
- 로그에서 비밀번호, 쿠키, 토큰을 가립니다.
- 서버가 시작할 때 새 버전 확인을 위해 GitHub에 한 번 요청합니다. 인증 정보나 캘린더 데이터는 보내지 않습니다.

## 문제 해결

**무엇이 문제인지 모르겠을 때**: AI 어시스턴트에게 `check_connection` 실행을 요청하세요. 로그인 가능 여부, 서버 버전, 업데이트 여부, 읽기 전용 여부를 확인하고 다음에 할 일을 알려줍니다. 도구 호출이 실패하면 응답이 `[AUTH_FAILED]`, `[NETWORK]` 같은 분류 코드로 시작하고 이어서 다음에 할 일이 나옵니다.

**목록에서 일부 항목이 빠져 있을 때**: TimeTree 응답의 일부가 예상과 다른 형식이어도 목록은 나머지 올바른 항목을 반환하고, 제외한 개수를 `skipped_items`로 알려줍니다.

**"Missing required environment variables"**: MCP 설정에 `TIMETREE_EMAIL`과 `TIMETREE_PASSWORD`를 넣습니다. Claude Desktop 확장 프로그램이라면 설정을 열어 다시 입력합니다.

**로그인 실패**: 같은 이메일과 비밀번호로 TimeTree 웹 앱에 로그인되는지 확인합니다. 이 서버는 이메일과 비밀번호 로그인만 지원합니다.

**캘린더나 일정이 안 나옴**: 계정에 캘린더가 있는지 확인하고 클라이언트의 MCP 로그를 봅니다. TimeTree 웹 API가 바뀌었을 수 있으니 [이슈](https://github.com/ODU33104/TimeTree-MCP/issues)로 알려주십시오.

질문과 버그 신고는 [GitHub Issues](https://github.com/ODU33104/TimeTree-MCP/issues)에서 받습니다.

## 동작 방식

서버는 이메일과 비밀번호로 TimeTree 웹 앱에 로그인한 뒤, 웹 앱이 쓰는 엔드포인트를 그대로 호출합니다. 세션이 만료되면 다시 로그인하고, 요청은 초당 10회로 제한하며 HTTP 429에는 재시도합니다. 일정이 많은 캘린더도 모든 페이지를 읽습니다.

쓰기 요청에는 CSRF 토큰이 필요하며, 서버가 로그인 후 TimeTree 웹 페이지에서 읽어옵니다.

## 기여

이슈와 PR을 환영합니다. [CONTRIBUTING.md](CONTRIBUTING.md)를 참고하십시오.

## 크레딧

이 프로젝트는 [ehs208/TimeTree-MCP](https://github.com/ehs208/TimeTree-MCP)의 포크입니다. upstream 기여자 여러분께 감사드립니다.

<a href="https://github.com/ehs208/TimeTree-MCP/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ehs208/TimeTree-MCP" alt="upstream contributors">
</a>

[@eoleedi](https://github.com/eoleedi)의 [TimeTree-Exporter](https://github.com/eoleedi/TimeTree-Exporter)에서 API 분석 결과를 참고했습니다.

## 라이선스

MIT. [LICENSE](LICENSE)를 참고하십시오. TimeTree, Inc.와 관계가 없습니다. [DISCLAIMER.md](DISCLAIMER.md)를 참고하십시오.
