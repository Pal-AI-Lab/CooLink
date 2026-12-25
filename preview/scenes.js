/** 两个预览页共用的场景:打包给人看的(index.html)和调界面的(workbench.js)。普通脚本,双击打开的页面也能用。 */
{
  const back = (a) => { a.setFloating(false); a.voice.listen(false); a.buttons.close(); if (a.store.get().paused) a.apply({ paused: false }); if (a.link.state.phase !== 'connected') { a.link.setState({ phase: 'connected', computer: a.link.computers[0] }); } a.talk.clear(); a.panel.show('talk'); };
  const wear = (a, figure, scheme) => a.wearSkin({ ...a.store.get().skin, figure, scheme });
  const PALETTES = ['mint', 'fox', 'navigator', 'purple', 'lemon'];
  window.COOLINK_SCENES = {
    页面: {
      主页: (a) => back(a),
      对话: (a) => { back(a); a.open('chat'); },
      装扮: (a) => { back(a); a.open('dress'); },
      设置: (a) => { back(a); a.open('settings'); },
      选电脑: (a) => { back(a); a.open('connect'); },
    },
    '和 Coo 说话': {
      'Coo 提问': (a) => { back(a); a.send('晚上七点要出门'); },
      '让 Coo 看电脑': (a) => { back(a); a.send('电脑上的导出跑完了吗？'); },
      连续做很多事: (a) => {
        back(a); a.open('chat');
        const did = (...steps) => a.chat.add({ kind: 'activity', steps, ms: steps.length * 1400 });
        a.chat.add({ kind: 'user', text: '帮我把桌面收拾一下' });
        did('pet_cua_screenshot', 'pet_cua_click', 'pet_cua_drag'); did('pet_move_to'); did('read_file', 'edit_file'); did('pet_act', 'pet_cua_type'); did('alarm_set');
        a.chat.add({ kind: 'say', beats: [{ text: '收好啦，文件都按日期放进了「归档」。' }] });
        for (const touch of ['pet', 'poke', 'pet', 'throw', 'poke']) a.chat.add({ kind: 'touch', touch });
      },
      说很长的话: (a) => { back(a); a.talk.say([{ text: '周会资料我看完了，分三块说。第一块是进度，上周定的七件事做完了五件，剩下两件卡在同一个接口上。第二块是预算，比计划多用了一成，主要花在录音棚。第三块是下个月的安排，还差一个人负责测试，你想想找谁合适。' }]); },
      跳舞: (a) => { back(a); a.send('跳个舞吧'); },
      '按住 Coo': (a) => { back(a); a.buttons.open(); },
      持续倾听: (a) => { back(a); a.voice.listen(true); },
    },
    特殊情况: {
      第一次打开: (a) => { back(a); a.link.setState({ phase: 'offline', computer: null }); a.home.firstRun(); },
      连不上电脑: (a) => { back(a); a.link.disconnect(); setTimeout(() => a.send('明天下午三点改成四点'), 2200); },
      悬浮在外面: (a) => { back(a); a.setFloating(true); },
      'Coo 来通知': (a) => { back(a); a.setFloating(true); setTimeout(() => a.notify('还有十分钟就七点了，该出门啦。'), 500); },
    },
    形象: {
      Coo: (a) => { back(a); wear(a, 'coo'); },
      大肥鱼: (a) => { back(a); wear(a, 'whale', a.store.get().schemes.whale); },
      哈基米: (a) => { back(a); wear(a, 'kitten', a.store.get().schemes.kitten); },
      换个配色: (a) => { back(a); const s = a.store.get().skin; a.wearSkin({ ...s, figure: 'coo', palette: PALETTES[(PALETTES.indexOf(s.palette) + 1) % PALETTES.length] }); a.open('dress'); },
    },
  };
}
