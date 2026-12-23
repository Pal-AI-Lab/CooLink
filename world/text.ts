/** What the bot reads from this World: event lines, receipts and the words that fill ENV_PROMPT. Chinese for a deployment in Chinese, English for every other one. */

export type ModelLanguage = 'zh' | 'en';

/** Where something said on the phone ends up. */
export type Where = 'screen' | 'notification' | 'nowhere';
export interface SayReceipt { waitSec: number; selfSec: number; dropped: string[]; replaced: string | null; where: Where }

const zh = {
  typed: (user: string, text: string) => `[phone typed] ${user}:${text}`,
  heard: (user: string, text: string) => `[phone voice] ${user}:${text}`,
  image: (user: string, i: number, total: number) => `[${user}发来的图片 ${i}/${total}]`,

  answerClosed: (user: string, q: string) => `[phone answer] ${user}关掉了提问「${q}」,没有作答。`,
  answerPicked: (user: string, q: string, n: number, option: string) => `[phone answer] ${user}回答「${q}」:选了第 ${n} 项「${option}」`,
  answerWrote: (user: string, q: string, text: string) => `[phone answer] ${user}回答「${q}」:自己写了:「${text}」`,

  touch: (text: string) => `[phone touch] ${text}`,
  poked: (user: string, n: number) => (n > 1 ? `${user}戳了你 ${n} 下` : `${user}戳了你一下`),
  petted: (user: string, n: number) => (n > 1 ? `${user}摸了你好几下` : `${user}摸了摸你的头`),
  thrown: (user: string, crashed: boolean) => `${user}把你拎起来甩了出去${crashed ? ',你重重落地,摔晕了一会儿' : ''}`,
  dropped: (user: string, crashed: boolean) => `${user}把你拎起来,换了个地方放下${crashed ? ',你摔晕了一会儿' : ''}`,
  crashed: '你重重落地,摔晕了一会儿',

  figure: (body: string, note: string) => `[phone figure] 你在手机上现在的样子:${body}。${note ? `\n${note}` : ''}`,
  body: (name: string, about: string, picks: string[]) => `${name}${about ? `,${about}` : ''}${picks.length ? `(${picks.join(',')})` : ''}`,
  /** `since`: when it changed. */
  looking: (user: string, since: string) => `[phone] ${user} ${since} 起看得到手机上的你。`,
  notLooking: (user: string, since: string, notifies: boolean) => `[phone] ${user} ${since} 起看不到手机上的你。${notifies ? '你在手机上说的话会变成通知。' : '通知关着,你在手机上说的话要等下次打开才看得到。'}`,

  sayEmpty: '[phone_say 没执行] 脚本是空的。不想说话就不调用。',
  sayReceipt: (r: SayReceipt) => (r.where === 'notification' ? '对方现在看不到手机上的你,这段变成了手机通知。'
    : r.where === 'nowhere' ? '对方现在看不到手机上的你,通知也关着;下次打开 CooLink 时能在对话页里看到。'
    : `${r.waitSec > .5 ? `已排队,前面还有约 ${Math.round(r.waitSec)} 秒` : '已开始显示'},这段约 ${Math.round(r.selfSec)} 秒。`)
    + (r.replaced !== null ? `替换了还没回答的提问「${r.replaced}」。` : '')
    + (r.dropped.length ? `\n[执行参数] 当前形象的词表里没有这些标记,已略过:${r.dropped.join('、')}。` : ''),
  askEmpty: '[phone_ask 没执行] question 是空的。',
  askNoWay: '[phone_ask 没执行] 没有选项,又不允许自己写,没法作答。',
  askReceipt: (replaced: string | null, cut: boolean, where: Where) => '已问出。'
    + (where === 'screen' ? '' : where === 'notification' ? '对方现在看不到手机上的你,问题变成了手机通知,在通知里就能选。' : '对方现在看不到手机上的你,通知也关着,下次打开 CooLink 时才看得到。')
    + (replaced !== null ? `替换了还没回答的上一个提问「${replaced}」。` : '')
    + (cut ? '只显示了前 3 个选项。' : '')
    + '回答到了会以 [phone answer] 事件送达。',
  actNone: (dropped: string[]) => `[phone_act 没执行] 当前形象的词表里没有这些动作${dropped.length ? `(${dropped.join('、')})` : ''}。`,
  actReceipt: (actions: string[], dropped: string[], front: boolean) => `${front ? '开始依次做' : '对方现在看不到手机上的你。依次做'}:${actions.join(' → ')}。`
    + (dropped.length ? `\n[执行参数] 当前形象的词表里没有这些,已略过:${dropped.join('、')}。` : ''),
  reply: (user: string, language: string) => `对${user}说的话,气泡、提问和选项,都用${language}。`,
};

const en: typeof zh = {
  typed: (user, text) => `[phone typed] ${user}: ${text}`,
  heard: (user, text) => `[phone voice] ${user}: ${text}`,
  image: (user, i, total) => `[image ${i}/${total} from ${user}]`,

  answerClosed: (user, q) => `[phone answer] ${user} closed the question "${q}" without answering.`,
  answerPicked: (user, q, n, option) => `[phone answer] ${user} answered "${q}": picked option ${n}, "${option}"`,
  answerWrote: (user, q, text) => `[phone answer] ${user} answered "${q}" in their own words: "${text}"`,

  touch: (text) => `[phone touch] ${text}`,
  poked: (user, n) => (n > 1 ? `${user} poked you ${n} times` : `${user} poked you`),
  petted: (user, n) => (n > 1 ? `${user} patted you several times` : `${user} patted your head`),
  thrown: (user, crashed) => `${user} picked you up and threw you${crashed ? '; you landed hard and were knocked out for a moment' : ''}`,
  dropped: (user, crashed) => `${user} picked you up and put you down somewhere else${crashed ? '; you were knocked out for a moment' : ''}`,
  crashed: 'You landed hard and were knocked out for a moment',

  figure: (body, note) => `[phone figure] On the phone you now look like this: ${body}.${note ? `\n${note}` : ''}`,
  body: (name, about, picks) => `${name}${about ? `, ${about}` : ''}${picks.length ? ` (${picks.join(', ')})` : ''}`,
  looking: (user, since) => `[phone] ${user} has been able to see you on the phone since ${since}.`,
  notLooking: (user, since, notifies) => `[phone] ${user} has not been able to see you on the phone since ${since}. ${notifies ? 'What you say on the phone becomes a notification.' : 'Notifications are off, so what you say on the phone is seen the next time they open it.'}`,

  sayEmpty: '[phone_say not run] The script is empty. Do not call it when you have nothing to say.',
  sayReceipt: (r) => (r.where === 'notification' ? 'They cannot see you on the phone now; this became a notification.'
    : r.where === 'nowhere' ? 'They cannot see you on the phone now and notifications are off; this is on the conversation page the next time they open CooLink.'
    : r.waitSec > .5 ? `Queued behind about ${Math.round(r.waitSec)} s of earlier lines; this one takes about ${Math.round(r.selfSec)} s.` : `Showing now; this one takes about ${Math.round(r.selfSec)} s.`)
    + (r.replaced !== null ? ` Replaced the unanswered question "${r.replaced}".` : '')
    + (r.dropped.length ? `\n[arguments] These markers are not in the current figure's vocabulary and were skipped: ${r.dropped.join(', ')}.` : ''),
  askEmpty: '[phone_ask not run] question is empty.',
  askNoWay: '[phone_ask not run] No options and no own answer allowed, so there is no way to answer.',
  askReceipt: (replaced, cut, where) => ['Asked.',
    where === 'screen' ? '' : where === 'notification' ? 'They cannot see you on the phone now; the question became a notification, and they can pick an answer in it.' : 'They cannot see you on the phone now and notifications are off, so they see it the next time they open CooLink.',
    replaced !== null ? `Replaced the previous unanswered question "${replaced}".` : '',
    cut ? 'Only the first 3 options are shown.' : '',
    'The answer will arrive as a [phone answer] event.'].filter(Boolean).join(' '),
  actNone: (dropped) => `[phone_act not run] None of these are in the current figure's vocabulary${dropped.length ? ` (${dropped.join(', ')})` : ''}.`,
  actReceipt: (actions, dropped, front) => `${front ? 'Doing in order' : 'They cannot see you on the phone now. In order'}: ${actions.join(' → ')}.`
    + (dropped.length ? `\n[arguments] Not in the current figure's vocabulary, skipped: ${dropped.join(', ')}.` : ''),
  reply: (user, language) => `Speak to ${user} in ${language}: bubbles, questions and options alike.`,
};

export const TEXT: Record<ModelLanguage, typeof zh> = { zh, en };
