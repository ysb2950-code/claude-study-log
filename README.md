# claude-study-log

Claude를 공부하며 남기는 학습 기록을 Markdown으로 쓰고, 정적 사이트로 빌드해 GitHub Pages에 올리는 저장소입니다.

사이트 주소: https://ysb2950-code.github.io/claude-study-log/

## 글 추가 방법

`content/posts/` 폴더에 Markdown 파일을 하나 추가하면 됩니다. 파일 맨 위에 front matter를 적습니다.

```markdown
---
title: 글 제목
date: 2026-01-31
summary: 목록에 보일 한 줄 요약
---

본문을 Markdown으로 씁니다.
```

- `date`는 실제로 존재하는 `YYYY-MM-DD` 날짜여야 합니다. 형식이 틀리거나 없는 날짜이면 빌드가 실패합니다.
- main에 병합되면 GitHub Actions가 사이트를 다시 빌드해 배포합니다.

## 로컬 빌드와 테스트

Node.js(LTS)가 필요하고, 설치할 의존성은 없습니다.

```
npm test
npm run build
```

`npm run build` 결과는 `dist/`에 만들어집니다. 기본 경로는 `/claude-study-log/`이므로, 로컬에서 미리 보려면 `SITE_BASE=/`로 빌드한 뒤 `dist/`를 아무 정적 서버로 열면 됩니다.

PowerShell:

```powershell
$env:SITE_BASE='/'; npm run build
```

bash:

```bash
SITE_BASE=/ npm run build
```

예를 들어 `npx serve dist`처럼 정적 서버로 `dist/`를 열어 확인합니다.

## 폴더 구조

- `content/` : 글 원본. `home.md`는 첫 화면, `posts/`는 개별 글
- `src/` : 템플릿(`templates/`)과 정적 자원(`assets/`)
- `scripts/` : 빌드 스크립트와 Markdown 변환기
- `tests/` : `node --test`로 실행하는 테스트
- `.github/workflows/` : CI(`ci.yml`)와 Pages 배포(`pages.yml`)

## 개인정보 검사

`tests/privacy.test.js`가 저장소에 개인 경로나 이메일 같은 정보가 들어갔는지 검사합니다. PR마다 CI에서 `npm test`로 함께 실행됩니다.
