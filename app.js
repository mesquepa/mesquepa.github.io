(() => {
'use strict'

const el = id => document.getElementById(id)
const icon = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
let lang = 'ca'
let catalog
let route = []
const photo = /^imatges\/cataleg\/[a-f0-9]{32}\.(?:webp|jpg)$/
const tr = (ca, en) => lang === 'ca' ? ca : en
const label = val => val?.[lang] || val?.ca || ''
const href = parts => '#/' + parts.map(encodeURIComponent).join('/')
const amount = price => price ? new Intl.NumberFormat(tr('ca-ES','en-IE'), { style: 'currency', currency: 'EUR' }).format(Number(price.replace(',','.'))) : ''
function inspect(root) {
  const images = new Set()
  const object = v => v && typeof v === 'object' && !Array.isArray(v)
  const string = (v, max) => typeof v === 'string' && v.length <= max
  const check = valid => { if (!valid) throw new Error('Revisa l’estructura del catàleg, els noms, els preus i les rutes de les fotos.') }
  const texts = (v, max) => object(v) && string(v.ca, max) && string(v.en, max) && Object.keys(v).every(k => ['ca','en'].includes(k))
  function visit(v, key, depth) {
    check(depth <= 12 && object(v) && v.id === key && /^[a-z0-9][a-z0-9_-]{0,119}$/i.test(key) && !['constructor','prototype'].includes(key))
    check(depth === 0 ? v.type === 'root' : depth === 1 ? v.type === 'category' : ['subcategory','product'].includes(v.type))
    const allowed = depth ? ['id','type','name','image','color'] : ['id','type']
    if (depth) {
      check(texts(v.name, 160) && v.name.ca.trim())
      if (v.color !== undefined) check(['green','yellow','red'].includes(v.color))
      if (v.image !== undefined) {
        check(typeof v.image === 'string' && (!v.image || photo.test(v.image)))
        if (v.image) images.add(v.image)
      }
    }
    if (v.type === 'product') {
      allowed.push('desc','ingredients','price')
      check(string(v.price, 12) && /^(?:\d{1,8}(?:[.,]\d{1,2})?)?$/.test(v.price))
      check(texts(v.desc, 5000) && texts(v.ingredients, 5000))
    } else {
      allowed.push('children')
      check(object(v.children))
      for (const [k, child] of Object.entries(v.children)) visit(child, k, depth + 1)
    }
    check(Object.keys(v).every(k => allowed.includes(k)))
  }
  visit(root, 'root', 0)
  return images
}

const photoURL = path => photo.test(path) ? path : ''

function render() {
  if (!catalog) return
  document.documentElement.lang = lang
  el('ca').setAttribute('aria-pressed', lang === 'ca')
  el('en').setAttribute('aria-pressed', lang === 'en')
  let node = catalog
  route = []
  let crumbs = '<a href="#/">' + tr('Inici','Home') + '</a>'
  let parts
  try { parts = location.hash.slice(1).split('/').filter(Boolean).map(decodeURIComponent) } catch { parts = [] }
  for (const id of parts) {
    if (!node.children || !Object.prototype.hasOwnProperty.call(node.children, id)) {
      try { history.replaceState(null, '', href(route)) } catch {}
      break
    }
    node = node.children[id]
    route.push(id)
    const name = esc(label(node.name))
    crumbs += icon('next') + (route.length === parts.length ? '<span aria-current="page">' + name + '</span>' : '<a href="' + href(route) + '">' + name + '</a>')
  }
  el('crumbs').innerHTML = route.length ? crumbs : ''
  document.title = (route.length ? label(node.name) + ' · ' : '') + 'Més Que Pa'
  const root = node.type === 'root'
  const symbol = ['pa','probiotics','artesanies'].includes(route[0]) ? route[0] : 'pa'
  const image = (item, which) => {
    const src = photoURL(item.image)
    return src ? '<img src="' + esc(src) + '" alt="">' : '<span class="thumb">' + icon(which) + '</span>'
  }
  const price = item => item.price ? '<small>' + esc(amount(item.price)) + '</small>' : ''
  const title = '<div class="row"><h1>' + esc(label(node.name)) + '</h1>' + '</div>'
  let html = ''
  if (node.type === 'product') {
    const ingredients = label(node.ingredients)
    html = '<div class="product">' + image(node, symbol) + '<article>' + title +
      '<div class="price">' + esc(amount(node.price)) + '</div><p>' + esc(label(node.desc)) + '</p>' +
      (ingredients ? '<h3>Ingredients</h3><p>' + esc(ingredients) + '</p>' : '') + '</article></div>'
  } else {
    if (!root) html += title
    html += root ? '<div class="landing">' : '<div class="grid">'
    for (const [key, child] of Object.entries(node.children)) {
      const name = label(child.name)
      const address = href([...route, key])
      if (root) {
        const color = ['red','yellow'].includes(child.color) ? child.color : 'green'
        const src = photoURL(child.image)
        const which = ['pa','probiotics','artesanies'].includes(key) ? key : 'artesanies'
        html += '<div class="orbit"><a href="' + address + '" class="circle ' + color + (src ? ' with-photo' : '') + '">' +
          (src ? '<img src="' + esc(src) + '" alt="">' : icon(which)) + '<strong>' + esc(name) + '</strong></a>' + '</div>'
      } else {
        html += '<div class="tile"><a href="' + address + '">' + image(child, symbol) + '<div><strong>' + esc(name) + '</strong>' + price(child) +
          '</div>' + icon('next') + '</a>' + '</div>'
      }
    }
    html += '</div>'
    if (!Object.keys(node.children).length) html += '<p class="empty">' + tr('Encara no hi ha elements.','No items yet.') + '</p>'
  }
  el('app').innerHTML = html
}

el('ca').onclick = () => { lang = 'ca'; render() }
el('en').onclick = () => { lang = 'en'; render() }
window.addEventListener('hashchange', () => {
  render()
  window.scrollTo(0,0)
})
async function load() {
  const res = await fetch('db.json', { cache:'no-store', credentials:'omit' })
  if (!res.ok) throw new Error()
  const data = await res.json()
  inspect(data)
  catalog = data
  render()
}
load().catch(() => {
  el('app').innerHTML = '<p class="empty problem">No s’ha pogut obrir el catàleg. Comprova la connexió i el fitxer db.json.</p>'
})
})()
