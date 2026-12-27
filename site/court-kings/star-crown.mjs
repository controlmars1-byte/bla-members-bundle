// Admin-approved stars only. Provider IDs are explicit; names are never matched.
const NBA_BY_ESPN = new Map([["4278073","1628983"],["5104157","1641705"],["3934672","1628973"],["4065648","1628369"],["3112335","203999"],["3945274","1629029"],["1966","2544"],["4431678","1630178"],["3059318","203954"],["4251","202331"],["4566434","1630532"],["3202","201142"],["4871144","1630578"],["3136193","1626164"],["3032977","203507"],["3975","201939"],["5041939","1642843"],["4432166","1630595"],["4594268","1630162"],["3917376","1627759"],["3908809","1628378"],["6450","202695"],["3936299","1627750"],["4433255","1631096"],["4701230","1630552"],["4433621","1631105"],["4432816","1630163"],["4431671","1630183"],["6475","202691"],["5142620","1643411"],["5175737","1642865"],["4593841","1631248"],["4433134","1630567"],["3136195","1626157"],["3149673","1627783"],["4683021","1630166"],["3992","201935"],["6583","203076"],["4277905","1629027"],["4279888","1629630"],["4066261","1628389"],["4066259","1628368"],["3913176","1627742"]]);
const STAR_IDS = new Set(NBA_BY_ESPN.values());
const VALID_ID = /^[1-9][0-9]{0,11}$/;
export function renderStarCrown(row) {
  const nba = String(row?.nbaPlayerId ?? '');
  const espn = String(row?.espnPlayerId ?? '');
  if ((nba && !VALID_ID.test(nba)) || (espn && !VALID_ID.test(espn))) return '';
  const star = nba ? STAR_IDS.has(nba) && (!espn || NBA_BY_ESPN.get(espn) === nba) : NBA_BY_ESPN.has(espn);
  return star ? '<svg class="cks-avatar-star-crown" aria-hidden="true" focusable="false" viewBox="0 0 24 15"><path d="M2 3l5 4 5-5 5 5 5-4-2 9H4z" fill="#f4c24e" stroke="#6f410c" stroke-width="1.2" stroke-linejoin="round"/><path d="M4 13.5h16" stroke="#f4c24e" stroke-width="1.2" stroke-linecap="round"/></svg>' : '';
}
