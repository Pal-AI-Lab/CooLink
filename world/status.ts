/** What the small bubble over Coo's head says for a tool call, in Coopanion's words. Typed text, notes, window titles and coordinates never reach it. */
import { numberArg, stringArg, type DescribeTool, type PetStatus, type ToolArgs } from 'coopanion/status.ts';
import type { ModelLanguage } from './text.ts';

const DETAIL_CHARS = 20;
const leaf = (path: string | undefined) => path?.replace(/[\\/]+$/, '').split(/[\\/]/).pop();

const WORDS = {
  zh: {
    read: '在查看', browse: '在翻阅', memory: '记忆', find: '在查找', search: '在搜索', write: '在写入', edit: '在修改', append: '在追加', delete: '在删除', moveFile: '在移动', save: '在保存',
    screen: '在查看屏幕', windows: '在查看打开的窗口', rightClick: '在右击', doubleClick: '在双击', click: '在点击', move: '在移动鼠标', drag: '在拖动', scroll: '在滚动', focus: '在切换窗口', type: '在打字', key: '在按键', wait: '在等待',
    alarmSet: '在设定闹钟', alarmList: '在查看闹钟', alarmCancel: '在取消闹钟', quoted: (s: string) => `「${s}」`, later: (n: number) => `${n} 分钟后`,
  },
  en: {
    read: 'Reading', browse: 'Browsing', memory: 'memory', find: 'Looking for', search: 'Searching', write: 'Writing', edit: 'Editing', append: 'Adding to', delete: 'Deleting', moveFile: 'Moving', save: 'Saving',
    screen: 'Looking at the screen', windows: 'Looking at the open windows', rightClick: 'Right-clicking', doubleClick: 'Double-clicking', click: 'Clicking', move: 'Moving the mouse', drag: 'Dragging', scroll: 'Scrolling', focus: 'Switching windows', type: 'Typing', key: 'Pressing keys', wait: 'Waiting',
    alarmSet: 'Setting an alarm', alarmList: 'Checking alarms', alarmCancel: 'Cancelling an alarm', quoted: (s: string) => `"${s}"`, later: (n: number) => `in ${n} min`,
  },
};

export function describeTool(language: () => ModelLanguage): DescribeTool {
  return (name: string, args: ToolArgs, done: boolean): PetStatus | null | undefined => {
    const w = WORDS[language()], show = (kind: PetStatus['kind'], text: string, detail?: string): PetStatus => ({ kind, text, ...(detail ? { detail: detail.length > DETAIL_CHARS ? `${detail.slice(0, DETAIL_CHARS)}…` : detail } : {}) });
    const path = () => leaf(stringArg(args, 'path'));
    switch (name) {
      case 'read_file': return show('read', w.read, path());
      case 'list_files': { const dir = leaf(stringArg(args, 'dir')); return show('browse', w.browse, dir ? `${dir}/` : done ? w.memory : undefined); }
      case 'glob_files': return show('browse', w.find, stringArg(args, 'glob_pattern'));
      case 'grep_files': { const p = stringArg(args, 'pattern'); return show('search', w.search, p ? w.quoted(p) : undefined); }
      case 'write_file': return show('write', w.write, path());
      case 'edit_file': return show('write', w.edit, path());
      case 'append_file': return show('write', w.append, path());
      case 'delete_file': return show('delete', w.delete, path());
      case 'move_file': return show('write', w.moveFile, leaf(stringArg(args, 'from')));
      case 'save_blob': return show('save', w.save, path());
      case 'pet_cua_screenshot': case 'pet_cua_zoom': return show('look', w.screen);
      case 'pet_cua_windows': return show('look', w.windows);
      case 'pet_cua_click': return stringArg(args, 'button') === 'right' ? show('click', w.rightClick) : numberArg(args, 'clicks') === 2 ? show('click', w.doubleClick) : done ? show('click', w.click) : null;
      case 'pet_cua_move': return show('click', w.move);
      case 'pet_cua_drag': return show('click', w.drag);
      case 'pet_cua_scroll': return show('scroll', w.scroll);
      case 'pet_cua_focus': return show('click', w.focus);
      case 'pet_cua_type': return show('type', w.type);
      case 'pet_cua_key': return show('type', w.key, stringArg(args, 'keys'));
      case 'pet_cua_wait': return show('wait', w.wait);
      case 'alarm_set': { const n = numberArg(args, 'in_minutes'); return show('alarm', w.alarmSet, stringArg(args, 'at') || (n === undefined ? undefined : w.later(n))); }
      case 'alarm_list': return show('alarm', w.alarmList);
      case 'alarm_cancel': return show('alarm', w.alarmCancel);
      // Coo's own bodies, here and on the desktop, are seen and not told of
      default: return name.startsWith('phone_') || name.startsWith('pet_') ? null : undefined;
    }
  };
}
