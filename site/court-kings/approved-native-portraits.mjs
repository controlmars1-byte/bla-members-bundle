// Transparent native portraits: served as 512px WebP; sha256 is the byte-preserved original PNG kept in /heads for provenance. Match explicit immutable provider IDs only.
const NATIVES = [
  {"nba":"1641705","espn":"5104157","sha256":"9be3023ed6e1f4867111bc4b4cdc81fb7269579516a3ec89293f0bc4727cd5a8","webp":"e2c4b4f0c546f1070855cf1f59fdb44c390cb58df337e448492217eb5bd759b1","pad":0,"shift":0,"clip":0},
  {"nba":"1642264","espn":"4845367","sha256":"534cefd604a4395492860a57c165ef96f809dae4537ca1c64c5699ebb20b8099","webp":"dd5f9909e549bcfa1cfda21953f3992194d203129216264b6b10e37e8a2d0e2d","pad":10,"shift":0,"clip":1},
  {"nba":"201939","espn":"3975","sha256":"7ee7dbe124ed6aaf151e2acab6209344bc4b489d7d624307093c256062ad1c12","webp":"c7457cec926fc9d7abb9e2c0af96728d9de8b77419a976fa9461432dc04d9203","pad":6,"shift":0,"clip":1},
  {"nba":"1630170","espn":"4395630","sha256":"1af8f710c6bad3e57b757a9d83ba2e7930ec65393fc145cb95a0f5efd333cbb9","webp":"65346f28a4a45c9377c50424e92bf08e97705c52fcf6c0711a1fed69a2a5a712","pad":0,"shift":0,"clip":0},
  {"nba":"1631172","espn":"4997526","sha256":"f6d01e511eb2d5295f61c34c69803d6341a16a3f419e6a60c6ed86b71fe91ca7","webp":"ce7b2830e846cd2aa6184e7cf4d4d88fd4fdd98901f0b01a8137926880113c9e","pad":0,"shift":0,"clip":0},
  {"nba":"1641729","espn":"5105839","sha256":"6df2676d6915d6d949366c55c22c599977e3f2d0fe79d4d009a225da0fcd4213","webp":"7df8b4aabf7b0dbbed7fca18941640350bd9192d9ddcf382646e527c0a6f9986","pad":0,"shift":0,"clip":0},
  {"nba":"1642846","espn":"4873138","sha256":"5b580e6d8dfd709d2ede3feb266b35f45347bb7b5514fb144e4736140352c58d","webp":"6333f62a8a29cb9df8c7dff8be7fb4696417d839916494d274ca0477a554c1c4","pad":0,"shift":0,"clip":0},
  {"nba":"1630168","espn":"4431680","sha256":"3b7f5e6c002d9b14b68c6a1e30e815ff5befe597e91690e7df14e96b0eef7736","webp":"6d662c07624bc08efd423f3f7132300072f06c2722b73cc43077669cd3171108","pad":0,"shift":0,"clip":0},
  {"nba":"1643411","espn":"5142620","sha256":"b478e75ae37c9f109464ba22ea64a86ecb3b36a4de72888f575fd649bfb78dd4","webp":"3a1079320601e18d6a4b5a870a1aace8782f8cd0129eac03921fa6d08a010257","pad":0,"shift":0,"clip":0},
  {"nba":"1630167","espn":"4278355","sha256":"890b1c14abf13d90028f8027a637c6c3c693faf3dc28b0bf9835f48dc7fcc998","webp":"fed6c051208d0c24230022f6f19b4bd9c2834cb5a3a974f9e6de819619598718","pad":0,"shift":0,"clip":0},
  {"nba":"1630241","espn":"4066757","sha256":"d30858fbd4df609c4239bf17b57697d9fde6ca46db1cedf0e42d362396392e39","webp":"ba8549b9b3f3d70daf5841e13c356cac51cdb3d1b0847f7744e5371ec4511f7d","pad":0,"shift":0,"clip":0},
  {"nba":"1642844","espn":"5037871","sha256":"288caf64bf6e130a69d1deddce72e07e1b39d992bc4a49abdae634008e748a40","webp":"1e396ef261e6a66bcb68092fcb53cbedbac2056fa7fb938a90f8966a14ec54ac","pad":0,"shift":0,"clip":0},
  {"nba":"1630549","espn":"4432194","sha256":"0d6aa6007e6ff9c412d49215cadf16321e56283f446269a2320763a1569b1315","webp":"1b2de6d2b04446f08bbab764f7edc58fcf0ce4e8439dc5303ec983d7aaa72799","pad":0,"shift":0,"clip":0},
  {"nba":"1630557","espn":"4280151","sha256":"a69bd75eec6b83e4bfbd929e01fe4f8e585dcac3c861bbd2d8a7dac7ec32523a","webp":"639bc46e6d5f561c95f6ebb715ddf3889ed916afc72ec2b6a92c2ed36781f33a","pad":0,"shift":0,"clip":0},
  {"nba":"1642266","espn":"4684272","sha256":"88ecca919b82194a9c97f6173a1883c32387d4ec35c77d4134caa14bc8be96eb","webp":"082d9878b761ce73402ec55f0399b93375ef1f74490c7214bac767fa882509b0","pad":0,"shift":0,"clip":0},
  {"nba":"1628398","espn":"3134907","sha256":"dda10d88dfa410a123e65b8536eaacb9a457f6aac8005221f795072a24c884eb","webp":"30089647a16282c60b6f07d872eb9e138fb1c1cbbade74e972786d3f34ff30ab","pad":8,"shift":0,"clip":1},
  {"nba":"1629001","espn":"4066436","sha256":"63af9e323fe78ebbc6d5e45a4114310bf9c92e84f78e11fef153d7137e23402f","webp":"d9e8e0cf1dedb43b2e5771c0e7a618f10226be709c3820f4dbb6e10cec81dc79","pad":9,"shift":0,"clip":1},
  {"nba":"1642856","espn":"5175643","sha256":"29f21447c0b2fad4dc15ed5b470ccaacd9b95544b9895cd07bb34fa71d4b48ee","webp":"f7016ebbbe6fb296a68d2e9b667b6496dcacd86974a8e193bdbaa5b3be2fbd8a","pad":0,"shift":0,"clip":0},
  {"nba":"1630191","espn":"4432810","sha256":"61ee3029e7479204f56ae5f326b7b1b6f81bd7ddbcf7ee1fb62e6771873afa1c","webp":"3201dd6a76003595504dfb839727bbf2ba6fe380780b1ef15d06774d39e5338b","pad":0,"shift":0,"clip":0},
  {"nba":"1630529","espn":"4277813","sha256":"0bb102b243ed47deea50c46674856779a608499f2d694c287b2d5c007f4afcd3","webp":"39cbb191d4a8f071aad8646f6b2dea55cdb2f9c7804fc25aaa21590fab713ffe","pad":0,"shift":0,"clip":0},
  {"nba":"1629008","espn":"4278104","sha256":"db2f40cafc7bdcd9a16cf3480ce4f3b74fad7d819abbfadd86743fcb46e7d7e5","webp":"956631a3374b98657eda547db0cbf0d9e55003c00cd7102b1daa5a19100538f6","pad":0,"shift":0,"clip":0},
  {"nba":"1641764","espn":"4709138","sha256":"6167e3b920ce8a4adf65a21bc798bdd4087056cf0d1591e77d4e12c7dede6989","webp":"f154811d788d412d72d5efa0c5b41a4115cd0015aaff9221676f57cdb0b733a9","pad":0,"shift":0,"clip":0},
  {"nba":"1629130","espn":"3157465","sha256":"cf2f1949fe83014c9439caef9ace0e5b4304cbb189649ba5b5470afce15bde85","webp":"bdcad6bd22053133ed6a902c4eb49c2eaa2cfad94329517202bbabb383fd7e9a","pad":0,"shift":0,"clip":0},
  {"nba":"1642868","espn":"5061568","sha256":"ca4b95f5445a1670889e75233b9354005a9abd47a91a557dd644eb38e088f8aa","webp":"1564feb4056d49744de4b55f559328e7712522d891cb1c3a6885a03758519bad","pad":2,"shift":0,"clip":1},
  {"nba":"1631157","espn":"4591725","sha256":"38fe17d926e45d42424854bea15189a709903438de6350fcb93c3ba0b04faaf9","webp":"ba60c80fa06742a90de571be223dbcc15e7e135c8982f40a280d706440a6e1ee","pad":8,"shift":0,"clip":1},
  {"nba":"1627826","espn":"4017837","sha256":"7fadfdc822acf9c776164b2fbd2e84752f059bb9fed680554c9cbf0c6f17442a","webp":"8eb6a4984f8abcad5ecfd4caaa27a5a352cc7c18101a3b2b730153c5ea8b6883","pad":0,"shift":0,"clip":0},
  {"nba":"1629004","espn":"3133602","sha256":"ae61ad706707352159b635ff2b4ece1ca9033853f47125a2d7c22cd32cc2c831","webp":"279cb204c63969d13fa3e87bc146a6a5692b2753e4d6472331d8166f788a5c78","pad":0,"shift":0,"clip":0},
  {"nba":"1629639","espn":"4395725","sha256":"004912b1f4880c4dda26018d55d16ac3728e4fb65fc0d30fb83254a9f6fb4fe1","webp":"8638070aad2354b76542be7960bce5a52a63057fa05901ddcb6d63c3ded5d209","pad":0,"shift":0,"clip":0},
  {"nba":"1642276","espn":"5105623","sha256":"545cbf8aa3398bc9151a8d4e797e3b01017cd815a7f93f5817b4a849211006b8","webp":"3dab34de4fd4d6d96f49e658256e7b249d573834127495b601859875191d5b38","pad":0,"shift":0,"clip":0},
  {"nba":"1630530","espn":"4397688","sha256":"6896042701188d71e4f43969a96e47d26c752306ebc44d3638a0c0a8d6fbd643","webp":"086782707c973660baa3b829043050139e099884935a30f2ffffec8fe68a60ff","pad":0,"shift":0,"clip":1},
  {"nba":"1642377","espn":"5112087","sha256":"00a257af55603ad0636f43b85a2482d32ffee7451e6d0a39e3789216f899c2a7","webp":"aad76b59acef9df413b169b78bb066386060d2b325135e8b1a8f6b1608ca1e57","pad":0,"shift":0,"clip":0},
  {"nba":"1627884","espn":"3936099","sha256":"9891e60f969b98d2ad60d627570372b44fd249dcf84d0d91d350881905af18d2","webp":"44af60d19fbfacc5107abded83a693ef9a146197a4466d666c993b27a59ab5eb","pad":0,"shift":0,"clip":0},
  {"nba":"1630559","espn":"4066457","sha256":"b753a54f009ceb9e3c28a1e76100b040bd31fa5f0113526c2832642db306abb8","webp":"db758e880a3511ddff7c3af7c936e9852c90f9fbac3b787e1464027f6c7d7eed","pad":0,"shift":8.7,"clip":0},
  {"nba":"1629675","espn":"4396971","sha256":"bd2a0f0747d190c5962238b007102dcf69c6557fb8dfa0d985c2720f163c62af","webp":"e522c84462bd05193e32e6e2e216eb3a198b14828c1d8b9135143729769646d6","pad":0,"shift":0,"clip":0},
  {"nba":"1628976","espn":"4277847","sha256":"8ff93e84e7385c9011385c9508d7c83667d868dca45c2f550b9edf0524d94851","webp":"4d7e32b8cd60378ca90ca5645182ec2cb3f444004eadabce979959b6582216be","pad":0,"shift":0,"clip":0},
  {"nba":"1630200","espn":"4395626","sha256":"0f6ec97c5b82463b8a8916fb018cf9769a21bd6cd7a6378c296e327bc530cb36","webp":"a92e32b258bd0a27e123cc35c62ff142e942960f8322f3dde8c9db852dfd7825","pad":2,"shift":0,"clip":1},
  {"nba":"1642907","espn":"4903027","sha256":"94e77291992184e6c5088767669d1c1d0eb8628b878e1571330bc4b04e9f979d","webp":"ae6d90f5ba663af13acaaccd3d8ca36e4cbe5447d8c23e1556e0fe464eddf975","pad":5,"shift":0,"clip":1},
  {"nba":"1642285","espn":"4433083","sha256":"7ea623d25b8634f4b5c0039899bb1be53fc040c17cf967cff27a09a17cfe438d","webp":"19288b5503e47b999c58b4d4f29e1db720ffe3afbcbb9adae0f018d961a08188","pad":0,"shift":0,"clip":0},
  {"nba":"1630174","espn":"4396909","sha256":"27f242f56d8c47fa0cc239aca272b9d240d75293f50fb4c3eb1cc17d88a3540c","webp":"9bfe148f2f4f399b589804e1db4f577c2cc50408099a46baaa88e42a595f399e","pad":0,"shift":0,"clip":0},
  {"nba":"1626181","espn":"2595516","sha256":"0c00fd43826947b3b6ec2195bc545921da2e324021a5aac8ce68eab6c1cc05cc","webp":"27ad3f9977c119f6cc4ffe0278f316ffbcfe3bffd00340bf630ca9a399691ce6","pad":0,"shift":0,"clip":0},
  {"nba":"1642874","espn":"5107173","sha256":"948b7e350201e2f7df2d458f8c91f63e8a412fbc009a888e9ac43e4a00a0dee1","webp":"aa8e914bf16c314ff8e9e301b32f6162faee3e1614abc3f817fa36e23b5d98a8","pad":0,"shift":0,"clip":0},
  {"nba":"1631217","espn":"4433249","sha256":"c4693f644d42469438affcc456023bcd3905084d9a7d7c544851b19034e0abf0","webp":"8333a50221781f93e2255af6e239b59640584248de8f3634e8939046145f37fc","pad":0,"shift":0,"clip":0},
  {"nba":"1628960","espn":"3135045","sha256":"c1884e6c7a7668a2fd04fe99992f77dfbf64ee7ab2af33d3de51c7de2f9736bd","webp":"54527633d064bc36b8ead4e04dd96139788ccf5b6046704043dc8137a8ed4424","pad":0,"shift":0,"clip":0},
  {"nba":"1641783","espn":"4702382","sha256":"f284af5bc13381bc411dbc611205f87743566149ed3efa8ae13bf195dba9c9c8","webp":"662be0eba9334596d0cea3d71c2dade62c58f6f26edbfa9daa8f204a84c8ce8e","pad":6,"shift":0,"clip":1},
  {"nba":"1630591","espn":"4432165","sha256":"b91e9d4dce116ab47bde047a1faae84c02a0bfe181ecb3ec6f7992a777057eae","webp":"69537b63fea8b28f87826331ae6103326ecbbc83597ffcdb139d740ace5cdbbb","pad":5,"shift":0,"clip":1},
  {"nba":"1629632","espn":"4395651","sha256":"1d8eaa43107d3fa68f3c9668ec826dac1e59f5abf7cf9c3e1d5fd3b443738392","webp":"64afb8261ff79a96158dc83164a597723532ae7c617733283cad4ccd75c701ff","pad":0,"shift":0,"clip":0},
  {"nba":"1629680","espn":"3907498","sha256":"65daf6b238b0a0cc6efe50df75cd1be085e39af9d8fc5293ca264cf512846704","webp":"f1f1063fd5c978ef67b5cd74c0f99d713d0b2914f020f23c1a51f380094833fb","pad":0,"shift":0,"clip":0},
  {"nba":"1641842","espn":"4683771","sha256":"e3d327649443f324c14056eb6aaa8d420d35f01d7a109e82726f4f983ec0be6f","webp":"0a1ef1df3aedf122361f86a4ce169e3c4cc9769b26819c36bca811f4d28f194f","pad":0,"shift":0,"clip":0},
  {"nba":"1642843","espn":"5041939","sha256":"8dbaf1c36ad4bc240778e7937dbafa73cb169ecf5fb27a665f73b32c7e998f8e","webp":"d357207b17f411f3b897c4bf4922f8d778f4a62f7998f06010a8a8c7553e3b99","pad":0,"shift":0,"clip":0},
  {"nba":"1642259","espn":"5160992","sha256":"fd7603c4658731394e6c0cc0f46290a2b25e87fb843d83cb3d9d1ea2b86d6723","webp":"2fafe67ac3d8e470cab64358ec8335ece27b4242ba91e4af8c48c8f588b0e4b1","pad":0,"shift":0,"clip":0},
  {"nba":"1628381","espn":"3908845","sha256":"c853c1e1f195fedb1e0df719d8cedf52ce49ccfc3c3af5d0d08b13f49ba1a54b","webp":"221d0944abcd85e9f1f8a8d6a428d134cc0f3b4115664b58437b89f51f3fb385","pad":0,"shift":0,"clip":0},
  {"nba":"1627751","espn":"3134908","sha256":"07e0ff7d1dbd44cbe150a3083b3a9f225a0ef01d65c7b2e1990c280c5937fb1f","webp":"81ab5e67bf2fb005693c32b93b9570a4864fd2d3757c599039f40eb9b0dfc2ff","pad":0,"shift":0,"clip":0},
  {"nba":"1629655","espn":"4278049","sha256":"487087bfa5072f3c69e176e664d83cec891aa68d9e5b3de3841bf30fe145733b","webp":"a05aa6840e7559ad039de6708995a3288dcd83b6e7037b1b4331e0aa89566adb","pad":0,"shift":0,"clip":0},
  {"nba":"1627750","espn":"3936299","sha256":"cc9ff8ae07dfe34e63f23dcef6e3130ae888e6a8a63b08b15c26729940dbd459","webp":"39e8dff2ce289a0e8e6986d3b031b3f1007643ed31d864fcbc701ab34d6cafd1","pad":0,"shift":0,"clip":0},
  {"nba":"1628983","espn":"4278073","sha256":"17f51802c3089bbd7de3cab418c9f2a1053d13e85d95eaedd82454eb8579b2c6","webp":"45ed008d5c13a26c40836d6d17d10b1a81dfb36290c1ed88c3532375ee64d285","pad":0,"shift":0,"clip":0},
  {"nba":"1630558","espn":"4278053","sha256":"bbff6917cef7aae2320243dd755461875f075ef76fa27876d298331e9475ae18","webp":"96cda7d2f50aef42142ac638a8cbb5ec8967662ab6212fd67c00969be8b31c8e","pad":0,"shift":0,"clip":0},
  {"nba":"1641718","espn":"4433627","sha256":"fe42f347a8c6318d9619e48133aa4c9d8353fa6b9b98af19b2a0a0bcacccc69b","webp":"47d080cf16b6b0b7e68dcffc2f3f87933bea6feb6bca6e04c8d0d522c5b282d3","pad":0,"shift":0,"clip":0},
  {"nba":"1642273","espn":"5174563","sha256":"005a9f9e372e027a2cc7da33bcfe4ff1eec9de8a7222d4e742246fbb0f8351e2","webp":"aed35d4fed4a67057f1de7f1152072a8abdddd98a8ecf987dee019d4da4806aa","pad":0,"shift":0,"clip":0},
].map(entry => Object.freeze({
  ...entry,
  path: '/court-kings/heads/' + entry.nba + '.' + entry.webp.slice(0, 16) + '.webp',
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
