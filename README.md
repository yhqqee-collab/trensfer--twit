# 환승연애

헤어진 연인과 한 집에서 보내는 일주일 — 모바일 연애 시뮬레이션.

## 폴더

- `public/` — 배포용 정적 파일 (Cloudflare Pages 출력 폴더)
- `src/Main.dc.html` — 게임 원본 (Claude 디자인 캔버스와 같은 파일)
- `src/runtime.js` — 캔버스 없이 게임을 그리는 작은 런타임
- `src/img/` — 배경·소품 이미지, `src/images.json` — 캔버스 이미지 주소 ↔ 파일 이름
- `src/deploy-props.json` — 배포판 설정 (`creatorTools: false` = 테스트 도구 숨김)
- `build.py` — `src/` → `public/` 다시 만들기

## 게임을 고친 뒤

```
python3 build.py
```

## Cloudflare Pages

- Framework preset: None
- Build command: (비움)
- Build output directory: `public`
