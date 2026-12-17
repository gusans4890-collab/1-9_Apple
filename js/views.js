// 시점 목록.  좌표는 Blender와 같습니다: x 동쪽, y 북쪽, 단위 m (원점 = 링 건물 중심).
// mode 'orbit' = 대상을 중심으로 돌려 보기, 'look' = 그 자리에 서서 360도 둘러보기 (h = 눈높이, 기본 1.7)
// 실내 시점은 floor(바닥 높이 m)를 적으면 지형 대신 그 높이에 섭니다.
export const VIEWS = [
  { id: "aerial",      name: "하늘에서",     mode: "orbit", at: [0, -190, 0],      from: [-430, -900, 430] },
  { id: "garage",      name: "주차동",       mode: "orbit", at: [-90, -560, 6],    from: [-300, -790, 130] },
  { id: "deck",        name: "주차동 사이 고가", mode: "look", at: [-99, -558],    to: [10, -638], h: 6.3 },
  { id: "theater",     name: "시어터",       mode: "look",  at: [92, -402],        to: [136, -442] },
  { id: "observatory", name: "전망시설",     mode: "look",  at: [-38, -439],       to: [-29, -426], h: 2.4 },
  { id: "courtyard",   name: "중앙정원",     mode: "look",  at: [30, 22],          to: [5, -33] },
  { id: "pond",        name: "연못",         mode: "look",  at: [-46, 27],         to: [-66, 47] },
  { id: "tunnel",      name: "터널 입구",    mode: "look",  at: [-212, -352],      to: [-182, -285], h: 3 },
  { id: "wolfe",       name: "울프로드 정문", mode: "look", at: [-366, 8],         to: [-322, -28] },
  { id: "tantau",      name: "탄타우 정문",  mode: "look",  at: [214, -516],       to: [181, -530] },
  { id: "homes",       name: "옆 아파트",    mode: "orbit", at: [-340, -250, 4],   from: [-480, -450, 120] },
  // 다음 단계에서 채울 실내 시점 (soon을 지우고 floor, at, to를 넣으면 켜집니다)
  { id: "lobby",       name: "아트리움",     mode: "look",  at: [5.9, -224.6],     to: [-4, -205], floor: .17 },
  { id: "cafe",        name: "식당",         mode: "look",  at: [146, 166],        to: [154, 140], floor: .17 },
  { id: "office",      name: "업무 공간",    mode: "look",  at: [-188.9, -78.3],   to: [-177.5, -94.4], floor: 4 },
  { id: "garden",      name: "정원 쪽 복도", mode: "look",  at: [-87.6, 151.7],    to: [-104, 140.8], floor: 8 },
  { id: "hall",        name: "바깥쪽 복도",  mode: "look",  at: [112.6, -195.1],   to: [134, -181], floor: 12 },
  { id: "below",       name: "지하",         soon: true },
];
