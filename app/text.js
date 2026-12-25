/**
 * All the app says, in Chinese; only start.js has its own, for web views too old to read this. The other ten languages of
 * Coopanion follow once the screens are settled: whole sentences here, never put together from pieces elsewhere.
 */
const LANG = 'zh';
export const T = {
  /** The name of something that has one in several languages, such as a figure pack. */
  of: (names) => names?.[LANG] ?? names?.en,
  placeholder: '输入想说的话…', listenAnswer: '等 Coo 说完…',
  nav: { chat: '对话', dress: '装扮', settings: '设置' }, stop: '停止倾听',
  talk: '按住说话，点一下持续倾听', send: '发送', addImage: '添加图片', takePhoto: '拍照', fromAlbum: '从相册选', shoot: '拍下', flip: '切换前后摄像头', noCamera: '打不开相机', noCameraText: '这台设备没有可用的相机，或者没有允许 CooLink 使用它。可以在系统设置里允许，也可以从相册选。', removeImage: '移除图片',
  listening: '正在倾听…', release: '松开发送 · 上滑取消', releaseInto: '松开写入 · 上滑取消', cancelTalk: '松开取消', heldBack: '继续后送达',
  close: '关闭', cancel: '取消', ok: '确定',
  // the computer
  computer: '电脑', current: '已连接的电脑', connectComputer: '连接电脑', connecting: '正在连接…', offline: '未连接', gone: (name) => `没连上「${name}」`, noComputer: '还没有连接电脑', lastOne: '上次的电脑',
  found: '同一网络中的电脑', scanning: '正在查找…', byAddress: '填写地址', address: '地址', addressHint: '192.168.1.20:17790',
  disconnect: '断开', connect: '连接',
  // what Coo says while there is no computer to speak for it
  hello: '你好呀！我是 Coo，住在你的电脑里，以后这块屏幕的底边也归我啦。', helloBack: '你好，Coo！',
  findMe: '我住在哪台电脑里？', typeAddress: '我来填地址',
  askCode: (name) => `要去「${name}」，把它屏幕上的配对码告诉我。`, codeTitle: '配对码', pairing: '正在配对…', codeWhere: '在电脑上 Coopanion 的「习惯 → 其他设备」里生成。',
  scan: '扫码', scanHint: '对准电脑上「习惯 → 其他设备」里的二维码', scanOther: '这不是配对用的二维码', scanDenied: '没有相机权限，扫不了。可以在系统设置里打开，或者填地址。', scanAgain: '再扫一次', scanOld: '这个二维码过期了，在电脑上重新生成一个吧。', scanFar: '扫到了，但连不上那台电脑。确认手机和它在同一个网络里。',
  paired: '连上啦！想摸、想戳、想拎起来都行。',
  lost: (name) => `现在连不上「${name}」，这句先留着。`, lostAlone: '我现在答不了，这句先留着。', unsaid: '现在连不上电脑，你刚才的话先留着，连上了我就看。', retry: '再试一次', another: '换一台',
  // Coo's buttons
  pause: '暂停', resume: '继续', paused: '已暂停', openApp: '打开 CooLink', hide: '隐藏',
  // conversation
  you: (text) => `你：${text}`, choose: '选一个，或者直接说', chooseOnly: '选一个', notNow: '先不答', goAnswer: '去回答', showAll: '看全部',
  thinking: '正在思考…', toBottom: '回到底部', empty: '还没有和 Coo 说过话。',
  voice: '语音', images: (n) => `图片 ×${n}`, steps: (n) => `完成了 ${n} 项操作`, stepCount: (n) => `${n} 步`, computerUse: '操作电脑',
  runs: (n) => `连续 ${n} 个动作`, runsMine: (n) => `你连续做出了 ${n} 个动作`,
  touch: { poke: '你戳了 Coo 一下', pet: '你摸了摸 Coo', throw: '你把 Coo 拎起来甩了出去', drop: '你把 Coo 拎起来换了个地方', crash: 'Coo 重重落地，摔晕了一会儿' },
  dressed: '你为 Coo 更换了装扮', desk: '电脑', versions: '电脑上的 Cortico 和 CooLink 版本对不上，请都更新到最新版。',
  unreachable: (name) => `「${name}」没有应答。确认手机和它在同一个网络里，它的「习惯 → 其他设备」里的开关打开了。`, wrongCode: '配对码不对，或者已经过期。', waitCode: '等一秒再试。',
  switchedOff: '电脑上把 CooLink 停用了。在 Cortico 的 World 页面启用它，Coo 就会过来。',
  otherPhone: '这台电脑已经换成另一部手机了。想用这部，重新配对一次。', stillTaken: '这台电脑还连着另一部手机。在电脑上把那部手机移除，再连一次。',
  /** What may keep the phone from its computer, as far as the phone can tell (platform.js `scan`). */
  inTheWay: { wifi: '手机没有连 Wi-Fi，先连上电脑所在的网络。', vpn: '手机开着 VPN，它可能挡住了家里的网络，关掉再试试。', failed: '这部手机没能开始查找，把 Wi-Fi 关掉再打开试试。' },
  foundNone: (why) => `没有找到。${why ?? '确认手机和电脑在同一个网络里，电脑上「习惯 → 其他设备」里的开关打开了。'}`, lookAgain: '再找一次',
  noScan: '在下面填写电脑的地址。', removed: '电脑那边把这部手机移除了，重新配对一下吧。',
  /** Tool steps between two of Coo's lines, as the conversation names them (steps.js); others are left out. */
  step: {
    read_file: '查看文件', list_files: '翻阅记忆', glob_files: '查找文件', grep_files: '搜索记忆', write_file: '写入文件', edit_file: '修改文件', append_file: '追加内容', delete_file: '删除文件', move_file: '移动文件', save_blob: '保存附件',
    pet_cua_screenshot: '查看电脑屏幕', pet_cua_zoom: '放大查看屏幕', pet_cua_click: '点击鼠标', pet_cua_move: '移动鼠标', pet_cua_drag: '拖动鼠标', pet_cua_mouse_down: '按下鼠标', pet_cua_mouse_up: '松开鼠标', pet_cua_scroll: '滚动页面', pet_cua_type: '输入文字', pet_cua_key: '按键', pet_cua_windows: '查看打开的窗口', pet_cua_focus: '切换窗口', pet_cua_wait: '等待',
    alarm_set: '设定闹钟', alarm_list: '查看闹钟', alarm_cancel: '取消闹钟', pet_move_to: '在电脑上走动', pet_act: '在电脑上做动作', pet_set: '调整自己', pet_quiet: '安静一会儿', pet_see_self: '查看自己',
  },
  noEars: '这部手机没有装语音识别，先打字跟我说吧。', micDenied: '没有麦克风权限，我听不见。可以在系统设置里打开。', notHeard: '刚才没听成，再说一遍好吗？',
  mayNotify: '你不在这儿的时候，我有话想说就发通知，行吗？', notifyYes: '发吧', notifyNo: '先不用', notifyDenied: '系统没有允许。在手机的系统设置里打开 CooLink 的通知。',
  removePack: (name) => `删除「${name}」`, removePackText: '这部手机上的这个形象会被删除，要用时再导入。', removeGo: '删除', removeFailed: '没能删除',
  worn: (name) => `你将 Coo 更换为「${name}」`,
  today: '今天', yesterday: '昨天', now: '现在', monthDay: (m, d) => `${m} 月 ${d} 日`, seconds: (n) => `${n} 秒`,
  // pictures to send
  picture: '图片', pictureFailed: '图片读不出来', pictureFailedText: (n) => `${n > 1 ? `有 ${n} 张` : '这张'}的格式这部手机打不开。先在相册里另存为 JPEG，或者截一张图再发。`,
  // for who has the screen read aloud
  handle: '展开或收起', pokeCoo: '戳一下 Coo', petCoo: '摸摸 Coo', cooButtons: 'Coo 旁边的按钮', connectTo: (name) => `连接「${name}」`,
  // dressing
  figure: '形象', size: '大小', palette: '配色', head: '头顶', side: '配件', glasses: '眼镜', neck: '颈饰', saved: '收藏', save: '收藏这一身', unsave: (n) => `取消收藏「${n}」`, unsaved: '未收藏', version: '版本',
  parts: '部位', undo: '撤销', redo: '重做', random: '随机搭配', revert: '放弃更改', wear: '换上装扮', wearingIt: '正穿着这一身', importPack: '导入形象包',
  colour: '颜色', mainColour: '主色', accentColour: '点缀', otherColour: (n) => `正在调${n}，点一下换另一处`,
  colours: { body: '跟随身体', eye: '跟随眼睛', mint: '薄荷绿', leaf: '叶绿', lemon: '柠檬黄', fox: '红狐狸', claude: '克劳德', rose: '樱粉', purple: '虚式茈', navigator: '领航员', holo: '全息蓝' },
  importTitle: '导入形象包', importReading: '正在读取…', importSaving: '正在导入…', importNone: '没有找到形象包', importNoneText: (n) => `所选压缩文件往下 ${n} 层内没有 figure.json。`,
  importFailed: '导入失败', figureFailed: '这个形象用不了', importGo: '导入', importReplace: '替换',
  importWhat: (a, w, s) => [a && `${a} 组打扮`, w && `${w} 个表情和动作`, s && `${s} 个音效`].filter(Boolean).join('、'), importSkipped: (n) => `${n} 项内容当前版本不支持`, importExists: (v) => `已安装 ${v}，将被替换`,
  importPreview: '预览版不能导入，安装版可以。',
  // settings, in the words of Coopanion's 「习惯」 page
  behavior: '行为与互动', bubbles: '气泡', display: '显示与声音', away: '离开 CooLink 时', pauseCoo: '暂停 Coo', pauseHint: '暂停时说的话，继续后送达。',
  roam: '走动', roamIs: (v) => `走动：${v}`, roams: { free: '常走动', calm: '多待着', off: '不乱动' },
  wake: '回应模式', wakes: { none: '安静', poke: '默认', all: '积极' }, wakeHints: { none: '互动先记录，等你说话时一并回应', poke: '只有被戳的时候才回应', all: '所有互动都会回应' },
  callMe: '称呼', callMeNone: '伙伴', callMeHint: 'Coo 会用这个名字称呼你，电脑上也一起改变。', callMeAlone: 'Coo 会用这个名字称呼你。',
  fontSize: '字体尺寸', fontSample: '气泡里的字现在这么大。',
  cua: '电脑操作', cuaHint: '打开后，Coo 会观察电脑屏幕、操作鼠标和键盘。', cuaFirst: '第一次打开前，要在电脑上看过风险说明并确认。',
  night: '夜间模式', sound: '播放音效', vibrate: '触感反馈', vibrateHint: '摸到、拎起、落地时轻轻震动。',
  floatAllow: '接下来会打开系统设置。找到 CooLink，允许它显示在其他应用的上层，再回到这里。', floatGo: '去设置', floatDenied: '系统没有允许 CooLink 显示在其他应用的上层，Coo 出不来。', sayMyself: '我自己说',
  notify: '通知', notifyHint: 'Coo 主动说话和闹钟响起时通知。', floating: '悬浮显示', floatingHint: 'Coo 留在别的应用上面。',
};
