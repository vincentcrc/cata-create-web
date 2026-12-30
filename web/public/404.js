const toggle = document.querySelector('button')
let english = false
try {
  english = localStorage.getItem('cata-language') === 'en'
} catch {}
function apply() {
  document.documentElement.lang = english ? 'en' : 'zh-CN'
  document.querySelector('h1').textContent = english ? 'This frame is missing' : '这里没有这个画面'
  document.querySelector('p').textContent = english
    ? 'Projects stay in the browser where you created them.'
    : '项目保存在创建它的浏览器里。'
  document.querySelector('a').textContent = english ? 'Back to the studio →' : '回到创作工作台 →'
  toggle.textContent = english ? '中文' : 'English'
}
toggle.onclick = () => {
  english = !english
  try {
    localStorage.setItem('cata-language', english ? 'en' : 'zh')
  } catch {}
  apply()
}
apply()
