# 공개 소싱 목록

매일 한국시간 08:47에 레인 카카오스토리와 로건 인스타그램의 공개 목록을 읽습니다. GitHub Actions의 **공개 소싱 목록 업데이트 → Run workflow**에서 즉시 실행할 수도 있습니다. GitHub 예약 실행은 대기열 상황에 따라 지연될 수 있습니다.

로건 프로필에서 게시물 목록을 표시하지 않으면 [브랜드의 공개 프로필 임베드](https://www.instagram.com/logan_bin/embed/)에 표시된 범위도 확인합니다. 작성자가 로건이고 상품명과 대표사진이 함께 있는 게시물만 포함합니다. 임베드로 일부 게시물만 확인한 경우 ‘일부 수집’으로 표시하며 나머지 보관 기록을 유지합니다.

[공개 목록 데이터](../data/sourcing.json)에는 거래처가 직접 게시한 상품명, 원문 주소, 게시일, 관찰·변경 시각, 채널 상태와 최근 5,000건의 변경 이력을 보관합니다. 같은 상품의 여러 게시물은 공식 글 번호로 구분합니다. 상품명과 사진을 함께 읽을 수 있는 최근 공개 피드만 확인합니다.

상품 설명과 사진의 변경은 실행 중 계산한 지문으로 대조합니다. 본문과 실물 이미지 주소는 결과에 넣지 않습니다. 지문만 GitHub Actions의 단기 캐시에 보관합니다. 캐시가 만료된 첫 실행에서는 설명 지문을 새로 채우고, 이후 실행부터 설명 변화를 기록합니다. 접근이 제한되면 채널 상태를 갱신하고 기존 상품을 유지합니다.

공개 페이지 읽기 모듈은 운영 저장소의 `scripts/public-feeds.cjs`와 동일한 파일입니다. 추출 방식이 바뀌면 두 사본을 같은 내용으로 갱신합니다. 공개 파일 형식은 `scripts/update-catalog.cjs`의 허용 필드를 따릅니다. 배포 전에 `node --test scripts/update-catalog.test.cjs`로 공개 범위를 검증합니다.

로컬 수동 실행은 Node.js 22 이상에서 진행합니다.

```sh
npm install --prefix "$HOME/.cache/dp-sourcing" --no-package-lock playwright@1.56.1
"$HOME/.cache/dp-sourcing/node_modules/.bin/playwright" install chromium
NODE_PATH="$HOME/.cache/dp-sourcing/node_modules" node scripts/update-catalog.cjs
```
