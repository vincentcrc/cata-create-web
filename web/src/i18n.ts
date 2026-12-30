import { en } from './messages'
export type Locale = 'zh' | 'en'
function initial(): Locale {
  try {
    return localStorage.getItem('cata-language') === 'en' ? 'en' : 'zh'
  } catch {
    return 'zh'
  }
}
let active = initial()
export const english = () => active === 'en'
export const language = () => active
export const bi = (zh: string, en: string) => (english() ? en : zh)
export function tr(zh: string): string {
  if (!english()) return zh
  return Object.hasOwn(en, zh) ? en[zh] : zh
}
function apply() {
  document.documentElement.lang = english() ? 'en' : 'zh-CN'
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute(
      'content',
      bi(
        '打开浏览器，从第一句剧本到一部动画。整理角色设定，画分镜，接入自己的模型，剪出第一版。免注册，项目保存在当前浏览器。',
        'Write scripts, organize characters, storyboard and edit animation in your browser. Bring your own models. No sign-up.'
      )
    )
}
export function switchLanguage() {
  active = english() ? 'zh' : 'en'
  try {
    localStorage.setItem('cata-language', active)
  } catch {
    /* Current tab still works. */
  }
  apply()
  return active
}
apply()
