# B7.2 �?" �ࠢ��⥫�� �⮢� ⮦���⢥��� �� ���������� (150 vs 255)

����: 2026-12-21. ���������� ������: ⮫쪮 ���������� �⥭�; production/���� ����� �� �������.

## ���祭���
- ���� ����� (B4/B5 ����ࠪ�): `data/bonus2/out/manual_review_pack_v2.csv` �?" 150 ���祭�� (candidate 120, unmatched 30; club 105, national 45).
- ���� ����� (B7.1, �� `data/bonus2/out/mapping_results.json`): `docs/bonus-2.0/B7_1_IDENTITY_MANUAL_REVIEW_PACKAGE.{csv,json,md}` �?" 255 ���祭�� (candidate 225, unmatched 30; club 56, national 199).
- `mapping_results.json` summary: total=690, auto_confirmed=435, candidate=225, unmatched=30, ambiguous=0, unresolvedCount=255; club 491/435 auto_confirmed (88.59%), national 199/0 auto_confirmed (0%).

## ���襭�� �ࠧ���ﭨ� +105 (150 -> 255)
- ����� ᮤ��-������ (internalKey): 95
- �� �⠫�� ����� 150, �� �⠫� unresolved � ����� 255: 55 (��� �⠫� `auto_confirmed` � ����� mapping_results � ����� �� ����� ��筮� �஢�ન)
- ����� unresolved � ����� 255, ������ �� �뫮 � ����� 150: 160
- ��⮢�� ��������: -55 + 160 = +105.

### ����� �� �⠫�� 150 ����� � unresolved (�� �⠫� auto_confirmed)
- club:arsenal:piero-hincapie => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:aston-villa:alejandro-garnacho => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:aston-villa:alysson => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:atletico-madrid:alejandro-grimaldo => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:atletico-madrid:cristian-romero => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:atletico-madrid:giuliano-simeone => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:atletico-madrid:lee-kang-in => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:borussia-dortmund:maximilian-beier => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:brighton:diego-gomez => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:brighton:georginio-rutter => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:brighton:mats-wieffer => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:brighton:pascal-gross => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:brighton:yankuba-minteh => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:chelsea:estevao-willian => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:chelsea:moises-caicedo => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:como:assane-diao => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:como:jesus-rodriguez => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:fenerbahce:irfan-can-kahveci => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:fenerbahce:kerem-akturkoglu => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:fenerbahce:matteo-guendouzi => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:fenerbahce:romelu-lukaku => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:galatasaray:aleksey-batrakov => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:galatasaray:lucas-torreira => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:galatasaray:yunus-akgun => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:inter:luis-henrique => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:juventus:edon-zhegrova => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:juventus:francisco-conceicao => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:juventus:jeremie-boga => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:juventus:jhon-lucumi => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:juventus:juan-cabal => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:juventus:pierre-kalulu => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:lille:dilane-bakwa => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:lille:ethan-mbappe => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:lille:gaetan-perrin => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:lille:osame-sahraoui => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:lille:soriba-diaoune => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:liverpool:rio-ngumoha => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:liverpool:ronald-araujo => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:liverpool:victor-munoz => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:manchester-city:matheus-nunes => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:manchester-city:rayan-cherki => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:manchester-united:amad-diallo => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:manchester-united:matheus-cunha => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:napoli:alisson-santos => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:napoli:costantino-favasuli => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:napoli:noa-lang => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:psg:illia-zabarnyi => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:psg:lucas-beraldo => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:psg:senny-mayulu => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:psg:willian-pacho => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:real-madrid:federico-valverde => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:roma:leonardo-balerdi => auto_confirmed (ls_auto_sa_candidate_bridge_agree)
- club:roma:matias-soule => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:tottenham:dejan-kulusevski => auto_confirmed (sa_auto_ls_candidate_bridge_agree)
- club:tottenham:marcos-senesi => auto_confirmed (ls_auto_sa_candidate_bridge_agree)

### ������ �᫥��� �⠫��� ��� � ������ 150 (��ࠧ�� �⠫��� 55)
- candidate: 65
- auto_confirmed: 55
- unmatched: 30

## �������⨢��� �⮢� �� ������
| �����ਠ | ���� ����� v2 (150) | ���� ����� B7.1 (255) |
|---|---:|---:|
| ������-�����ᥩ (���祭��) | 150 | 255 |
| ������� | 120 | 225 |
| Unmatched | 30 | 30 |
| ��� ��⮬��筮 ���������� (ambiguous) | 0 | 0 |
| ������ ����⮭� | 105 | 56 |
| ���������� ����⮭� | 45 | 199 |
| ��������� ��⡮���� � ������ (�� internalKey) | 150 | 255 |

## �⮣� �� �஢����騬�� ������ �� ����㡫�����
- �����᭮ `manual_review_pack_v2.csv`: ��� `manualDecision` �����, ��� `manualComment` ����� (0 ����ਠ���).
- �������� HTML-�����㬥�� (`docs/bonus-2.0/bonus2_manual_review.html`) ��宭� ᮣ��᭮ EVIDENCE_INDEX �ਨ�� ���४�� � `localStorage` �������; � �ந��樨 ���ਨ��⠭��� �襭�� �� �����६�.
- �⮣: ����� ��⢥ত����� �஢����騬�� ᮮ⢥���� � ���� � ���ࠧ�⭮� ����� ���.

## ����������� ������ � ����⮭��
- ���� �㡫����/�� ����� � ������� ������ (����� 255): 12 ���ᥩ � 6 ��㯯�� �� ����� ��⡮����� (��-����� ����⮤/�ᡮୠ�).
- ���⮢��� ��ࢨ� �� �����ୠ�⭮ � ⮬, ��� �ࠢ��쭮�� ᮮ⢥��⢨� ����� � ��� ��� ������ (��� �᫨�⥫�� �����७�⢮), �� �⠢�� ��७⢥��ࠧ������ �஢�ઠ ���� ����⮭� ����� � �쥪��.
