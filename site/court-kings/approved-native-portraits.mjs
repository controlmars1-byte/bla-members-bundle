// Byte-preserved transparent native portraits. Match explicit immutable provider IDs only.
const NATIVES = [
  {"nba":"1641705","espn":"5104157","sha256":"9be3023ed6e1f4867111bc4b4cdc81fb7269579516a3ec89293f0bc4727cd5a8","pad":0,"shift":0,"clip":0},
  {"nba":"1642264","espn":"4845367","sha256":"534cefd604a4395492860a57c165ef96f809dae4537ca1c64c5699ebb20b8099","pad":10,"shift":0,"clip":1},
  {"nba":"201939","espn":"3975","sha256":"7ee7dbe124ed6aaf151e2acab6209344bc4b489d7d624307093c256062ad1c12","pad":6,"shift":0,"clip":1},
  {"nba":"1630170","espn":"4395630","sha256":"1af8f710c6bad3e57b757a9d83ba2e7930ec65393fc145cb95a0f5efd333cbb9","pad":0,"shift":0,"clip":0},
  {"nba":"1631172","espn":"4997526","sha256":"f6d01e511eb2d5295f61c34c69803d6341a16a3f419e6a60c6ed86b71fe91ca7","pad":0,"shift":0,"clip":0},
  {"nba":"1641729","espn":"5105839","sha256":"6df2676d6915d6d949366c55c22c599977e3f2d0fe79d4d009a225da0fcd4213","pad":0,"shift":0,"clip":0},
  {"nba":"1642846","espn":"4873138","sha256":"5b580e6d8dfd709d2ede3feb266b35f45347bb7b5514fb144e4736140352c58d","pad":0,"shift":0,"clip":0},
  {"nba":"1630168","espn":"4431680","sha256":"3b7f5e6c002d9b14b68c6a1e30e815ff5befe597e91690e7df14e96b0eef7736","pad":0,"shift":0,"clip":0},
  {"nba":"1643411","espn":"5142620","sha256":"b478e75ae37c9f109464ba22ea64a86ecb3b36a4de72888f575fd649bfb78dd4","pad":0,"shift":0,"clip":0},
  {"nba":"1630167","espn":"4278355","sha256":"890b1c14abf13d90028f8027a637c6c3c693faf3dc28b0bf9835f48dc7fcc998","pad":0,"shift":0,"clip":0},
  {"nba":"1630241","espn":"4066757","sha256":"d30858fbd4df609c4239bf17b57697d9fde6ca46db1cedf0e42d362396392e39","pad":0,"shift":0,"clip":0},
  {"nba":"1642844","espn":"5037871","sha256":"288caf64bf6e130a69d1deddce72e07e1b39d992bc4a49abdae634008e748a40","pad":0,"shift":0,"clip":0},
  {"nba":"1630549","espn":"4432194","sha256":"0d6aa6007e6ff9c412d49215cadf16321e56283f446269a2320763a1569b1315","pad":0,"shift":0,"clip":0},
  {"nba":"1630557","espn":"4280151","sha256":"a69bd75eec6b83e4bfbd929e01fe4f8e585dcac3c861bbd2d8a7dac7ec32523a","pad":0,"shift":0,"clip":0},
  {"nba":"1642266","espn":"4684272","sha256":"88ecca919b82194a9c97f6173a1883c32387d4ec35c77d4134caa14bc8be96eb","pad":0,"shift":0,"clip":0},
  {"nba":"1628398","espn":"3134907","sha256":"dda10d88dfa410a123e65b8536eaacb9a457f6aac8005221f795072a24c884eb","pad":8,"shift":0,"clip":1},
  {"nba":"1629001","espn":"4066436","sha256":"63af9e323fe78ebbc6d5e45a4114310bf9c92e84f78e11fef153d7137e23402f","pad":9,"shift":0,"clip":1},
  {"nba":"1642856","espn":"5175643","sha256":"29f21447c0b2fad4dc15ed5b470ccaacd9b95544b9895cd07bb34fa71d4b48ee","pad":0,"shift":0,"clip":0},
  {"nba":"1630191","espn":"4432810","sha256":"61ee3029e7479204f56ae5f326b7b1b6f81bd7ddbcf7ee1fb62e6771873afa1c","pad":0,"shift":0,"clip":0},
  {"nba":"1630529","espn":"4277813","sha256":"0bb102b243ed47deea50c46674856779a608499f2d694c287b2d5c007f4afcd3","pad":0,"shift":0,"clip":0},
  {"nba":"1629008","espn":"4278104","sha256":"db2f40cafc7bdcd9a16cf3480ce4f3b74fad7d819abbfadd86743fcb46e7d7e5","pad":0,"shift":0,"clip":0},
  {"nba":"1641764","espn":"4709138","sha256":"6167e3b920ce8a4adf65a21bc798bdd4087056cf0d1591e77d4e12c7dede6989","pad":0,"shift":0,"clip":0},
  {"nba":"1629130","espn":"3157465","sha256":"cf2f1949fe83014c9439caef9ace0e5b4304cbb189649ba5b5470afce15bde85","pad":0,"shift":0,"clip":0},
  {"nba":"1642868","espn":"5061568","sha256":"ca4b95f5445a1670889e75233b9354005a9abd47a91a557dd644eb38e088f8aa","pad":2,"shift":0,"clip":1},
  {"nba":"1631157","espn":"4591725","sha256":"38fe17d926e45d42424854bea15189a709903438de6350fcb93c3ba0b04faaf9","pad":8,"shift":0,"clip":1},
  {"nba":"1627826","espn":"4017837","sha256":"7fadfdc822acf9c776164b2fbd2e84752f059bb9fed680554c9cbf0c6f17442a","pad":0,"shift":0,"clip":0},
  {"nba":"1629004","espn":"3133602","sha256":"ae61ad706707352159b635ff2b4ece1ca9033853f47125a2d7c22cd32cc2c831","pad":0,"shift":0,"clip":0},
  {"nba":"1629639","espn":"4395725","sha256":"004912b1f4880c4dda26018d55d16ac3728e4fb65fc0d30fb83254a9f6fb4fe1","pad":0,"shift":0,"clip":0},
  {"nba":"1642276","espn":"5105623","sha256":"545cbf8aa3398bc9151a8d4e797e3b01017cd815a7f93f5817b4a849211006b8","pad":0,"shift":0,"clip":0},
  {"nba":"1630530","espn":"4397688","sha256":"6896042701188d71e4f43969a96e47d26c752306ebc44d3638a0c0a8d6fbd643","pad":0,"shift":0,"clip":1},
  {"nba":"1642377","espn":"5112087","sha256":"00a257af55603ad0636f43b85a2482d32ffee7451e6d0a39e3789216f899c2a7","pad":0,"shift":0,"clip":0},
  {"nba":"1627884","espn":"3936099","sha256":"9891e60f969b98d2ad60d627570372b44fd249dcf84d0d91d350881905af18d2","pad":0,"shift":0,"clip":0},
  {"nba":"1630559","espn":"4066457","sha256":"b753a54f009ceb9e3c28a1e76100b040bd31fa5f0113526c2832642db306abb8","pad":0,"shift":8.7,"clip":0},
  {"nba":"1629675","espn":"4396971","sha256":"bd2a0f0747d190c5962238b007102dcf69c6557fb8dfa0d985c2720f163c62af","pad":0,"shift":0,"clip":0},
  {"nba":"1628976","espn":"4277847","sha256":"8ff93e84e7385c9011385c9508d7c83667d868dca45c2f550b9edf0524d94851","pad":0,"shift":0,"clip":0},
  {"nba":"1630200","espn":"4395626","sha256":"0f6ec97c5b82463b8a8916fb018cf9769a21bd6cd7a6378c296e327bc530cb36","pad":2,"shift":0,"clip":1},
  {"nba":"1642907","espn":"4903027","sha256":"94e77291992184e6c5088767669d1c1d0eb8628b878e1571330bc4b04e9f979d","pad":5,"shift":0,"clip":1},
  {"nba":"1642285","espn":"4433083","sha256":"7ea623d25b8634f4b5c0039899bb1be53fc040c17cf967cff27a09a17cfe438d","pad":0,"shift":0,"clip":0},
  {"nba":"1630174","espn":"4396909","sha256":"27f242f56d8c47fa0cc239aca272b9d240d75293f50fb4c3eb1cc17d88a3540c","pad":0,"shift":0,"clip":0},
  {"nba":"1626181","espn":"2595516","sha256":"0c00fd43826947b3b6ec2195bc545921da2e324021a5aac8ce68eab6c1cc05cc","pad":0,"shift":0,"clip":0},
  {"nba":"1642874","espn":"5107173","sha256":"948b7e350201e2f7df2d458f8c91f63e8a412fbc009a888e9ac43e4a00a0dee1","pad":0,"shift":0,"clip":0},
  {"nba":"1631217","espn":"4433249","sha256":"c4693f644d42469438affcc456023bcd3905084d9a7d7c544851b19034e0abf0","pad":0,"shift":0,"clip":0},
  {"nba":"1628960","espn":"3135045","sha256":"c1884e6c7a7668a2fd04fe99992f77dfbf64ee7ab2af33d3de51c7de2f9736bd","pad":0,"shift":0,"clip":0},
  {"nba":"1641783","espn":"4702382","sha256":"f284af5bc13381bc411dbc611205f87743566149ed3efa8ae13bf195dba9c9c8","pad":6,"shift":0,"clip":1},
  {"nba":"1630591","espn":"4432165","sha256":"b91e9d4dce116ab47bde047a1faae84c02a0bfe181ecb3ec6f7992a777057eae","pad":5,"shift":0,"clip":1},
  {"nba":"1629632","espn":"4395651","sha256":"1d8eaa43107d3fa68f3c9668ec826dac1e59f5abf7cf9c3e1d5fd3b443738392","pad":0,"shift":0,"clip":0},
  {"nba":"1629680","espn":"3907498","sha256":"65daf6b238b0a0cc6efe50df75cd1be085e39af9d8fc5293ca264cf512846704","pad":0,"shift":0,"clip":0},
].map(entry => Object.freeze({
  ...entry,
  path: '/court-kings/heads/' + entry.nba + '.' + entry.sha256.slice(0, 16) + '.png',
}));
export const APPROVED_NATIVE_PORTRAITS = Object.freeze(NATIVES);
const byNba = new Map(NATIVES.map(entry => [entry.nba, entry]));
const byEspn = new Map(NATIVES.map(entry => [entry.espn, entry]));
const ID = /^[1-9][0-9]{0,11}$/;
function checkedId(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' && (typeof value !== 'number' || !Number.isSafeInteger(value))) return null;
  const checked = String(value);
  return ID.test(checked) ? checked : null;
}

export function nativePortraitFor(row) {
  const direct = checkedId(row?.nbaPlayerId);
  const stat = checkedId(row?.nbaStats?.nbaPlayerId);
  const espn = checkedId(row?.espnPlayerId);
  if (direct === null || stat === null || espn === null || (direct && stat && direct !== stat)) return null;
  const nba = direct || stat;
  if (nba && espn) {
    const entry = byNba.get(nba);
    return entry && entry.espn === espn ? entry : null;
  }
  return (nba ? byNba.get(nba) : byEspn.get(espn)) || null;
}
