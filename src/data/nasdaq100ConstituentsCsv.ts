/**
 * Nasdaq-100 구성 종목 원본 — Wikipedia 「List of NASDAQ-100 companies」 표(2026-12-21 기준 사본, CC BY-SA 4.0).
 * 2026-12-21 연례 리컨스티튜션 반영: 편입 ANT(Anthropic)·GM·HLT·KMB·MDLN / 편출 ALNY·CRWV·DXCM·MCHP·ODFL.
 * Nasdaq 공식 발표(2026-12-11)와 같은 명단이다. 지수는 100개 회사·101개 증권으로 이뤄진다 —
 * Alphabet Inc.가 Class A(GOOGL)와 Class C(GOOG) 두 증권으로 들어 있어 종목 줄은 101개다.
 * 열: 종목코드|회사명|ICB 업종|ICB 세부 업종.
 * 시세·시가총액은 여기 넣지 않는다 — `/api/sp500-heatmap?universe=nasdaq100`이 Yahoo 시세로 채운다.
 * S&P 500 표에 이미 있는 86개 종목은 `src/lib/sp500.ts` 메타데이터(GICS·CIK)를 재사용하고,
 * 이 표의 ICB 분류는 S&P 500에 없는 15개 종목에만 쓴다. 그 15개의 CIK는 SEC company_tickers.json(2026-12-28)에서 확인한다.
 * 구성이 바뀌면 이 표만 고친다.
 */
export const NASDAQ100_CONSTITUENTS_CSV = `ADBE|Adobe Inc.|Technology|Software
AMD|Advanced Micro Devices|Technology|Semiconductors
ABNB|Airbnb|Consumer Discretionary|Diversified Commercial Services
GOOGL|Alphabet Inc. (Class A)|Technology|Software
GOOG|Alphabet Inc. (Class C)|Technology|Software
AMZN|Amazon|Consumer Discretionary|Catalog/Specialty Distribution
AEP|American Electric Power|Utilities|Electric Utilities
AMGN|Amgen|Health Care|Biotechnology
ADI|Analog Devices|Technology|Semiconductors
ANT|Anthropic|Technology|Software
AAPL|Apple Inc.|Technology|Computer Hardware
AMAT|Applied Materials|Technology|Semiconductors
APP|AppLovin|Technology|Software
ARM|Arm Holdings|Technology|Semiconductors
ASML|ASML Holding|Technology|Industrial Machinery
ALAB|Astera Labs|Technology|Semiconductors
ADSK|Autodesk|Technology|Software
ADP|Automatic Data Processing|Industrials|Diversified Commercial Services
AXON|Axon Enterprise|Industrials|Ordnance & Accessories
BKR|Baker Hughes|Energy|Oil Equipment & Services
BKNG|Booking Holdings|Consumer Discretionary|Transportation Services
AVGO|Broadcom|Technology|Semiconductors
CDNS|Cadence Design Systems|Technology|Software
CTAS|Cintas|Industrials|Garments & Clothing
CSCO|Cisco|Telecommunications|Computer Communications Equipment
CCEP|Coca-Cola Europacific Partners|Consumer Staples|Soft Drinks
CMCSA|Comcast|Telecommunications|Cable & Other Pay Television Services
CEG|Constellation Energy|Utilities|Electric Utilities
CPRT|Copart|Consumer Discretionary|Retail
COST|Costco|Consumer Discretionary|Department/Specialty Retail Stores
CRWD|CrowdStrike|Technology|Software
CSX|CSX Corporation|Industrials|Railroads
DDOG|Datadog|Technology|Software
FANG|Diamondback Energy|Energy|Oil & Gas Production
DASH|DoorDash|Technology|Software
EXC|Exelon|Utilities|Power Generation
FAST|Fastenal|Industrials|Construction & Materials
FER|Ferrovial|Industrials|Military, Government, Technical
FTNT|Fortinet|Technology|Computer Peripheral Equipment
GEHC|GE HealthCare|Health Care|Medical Electronics
GM|General Motors|Consumer Discretionary|Automobiles
GILD|Gilead Sciences|Health Care|Biotechnology
HLT|Hilton Worldwide|Consumer Discretionary|Hotels and Motels
HONA|Honeywell Aerospace|Industrials|Aerospace
HON|Honeywell Technologies|Industrials|Diversified Industrials
IDXX|Idexx Laboratories|Health Care|Biotechnology
INTC|Intel|Technology|Semiconductors
INTU|Intuit|Technology|Computer Software
ISRG|Intuitive Surgical|Health Care|Industrial Specialties
KDP|Keurig Dr Pepper|Consumer Staples|Soft Drinks
KMB|Kimberly-Clark|Consumer Staples|Personal Products
KLAC|KLA Corporation|Technology|Electronic Components
LRCX|Lam Research|Technology|Industrial Machinery
LIN|Linde plc|Basic Materials|Major Chemicals
LITE|Lumentum|Technology|Communication Equipment
MAR|Marriott International|Consumer Discretionary|Hotels and Motels
MRVL|Marvell Technology|Technology|Semiconductors
MDLN|Medline Inc.|Health Care|Medical Equipment
MELI|Mercado Libre|Consumer Discretionary|Catalog/Specialty Distribution
META|Meta Platforms|Technology|Software
MU|Micron Technology|Technology|Semiconductors
MSFT|Microsoft|Technology|Software
MSTR|MicroStrategy|Technology|Software
MRNA|Moderna|Health Care|Biotechnology
MDLZ|Mondelez International|Consumer Staples|Packaged Foods
MPWR|Monolithic Power Systems|Technology|Semiconductors
MNST|Monster Beverage|Consumer Staples|Soft Drinks
NBIS|Nebius Group|Technology|Computer Services
NFLX|Netflix, Inc.|Consumer Discretionary|Consumer Electronics
NVDA|Nvidia|Technology|Semiconductors
NXPI|NXP Semiconductors|Technology|Semiconductors
ORLY|O'Reilly Automotive|Consumer Discretionary|Specialty Retailers
PCAR|Paccar|Consumer Discretionary|Motor Vehicles
PLTR|Palantir Technologies|Technology|Software
PANW|Palo Alto Networks|Technology|Computer Peripheral Equipment
PAYX|Paychex|Industrials|Diversified Commercial Services
PYPL|PayPal|Industrials|Diversified Commercial Services
PDD|PDD Holdings|Technology|EDP Services
PEP|PepsiCo|Consumer Staples|Soft Drinks
QCOM|Qualcomm|Technology|Semiconductors
REGN|Regeneron Pharmaceuticals|Health Care|Biotechnology
RKLB|Rocket Lab|Industrials|Aerospace
ROP|Roper Technologies|Technology|Software
ROST|Ross Stores|Consumer Discretionary|Clothing/Shoe/Accessory Stores
SNDK|Sandisk|Technology|Electronic Components
STX|Seagate Technology|Technology|Electronic Components
SHOP|Shopify|Technology|Software
SPCX|SpaceX|Telecommunications|Telecommunications Services
SBUX|Starbucks|Consumer Discretionary|Restaurants
SNPS|Synopsys|Technology|Software
TMUS|T-Mobile US|Telecommunications|Telecommunications Services
TTWO|Take-Two Interactive|Consumer Discretionary|Miscellaneous Amusement & Recreation Services
TER|Teradyne|Technology|Semiconductors
TSLA|Tesla, Inc.|Consumer Discretionary|Automobiles
TXN|Texas Instruments|Technology|Semiconductors
TRI|Thomson Reuters|Technology|Software
VRTX|Vertex Pharmaceuticals|Health Care|Biotechnology
WMT|Walmart|Consumer Discretionary|Department/Specialty Retail Stores
WDC|Western Digital|Technology|Electronic Components
WDAY|Workday, Inc.|Technology|Software
XEL|Xcel Energy|Utilities|Conventional Electricity`;
