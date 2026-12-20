import openSourceCover from '../assets/covers/open-source.webp'
import toolCover from '../assets/covers/tool.webp'
import softwareCover from '../assets/covers/software.webp'
import websiteCover from '../assets/covers/website.webp'
import workCover from '../assets/covers/work.webp'

export type ArticleItem = {
  id: number
  title: string
  content: string | null
  created_at: string
  labels: string[]
  url: string
}

export type CategoryMeta = {
  key: string
  name: string
  code: string
  tint: string
  cover: string
}

const PREFIX_RE = /^\s*[【\[]([^】\]]+)[】\]]\s*/

const CATEGORIES: Array<CategoryMeta & { match: RegExp }> = [
  { key: 'open', name: '开源项目', code: 'OPEN', tint: '#cc785c', cover: openSourceCover, match: /开源/ },
  { key: 'tool', name: '工具', code: 'TOOL', tint: '#c98a3e', cover: toolCover, match: /工具/ },
  { key: 'software', name: '软件 / App', code: 'APP', tint: '#3f9a88', cover: softwareCover, match: /软件|app|播放器/i },
  { key: 'website', name: '网站', code: 'WEB', tint: '#2f7d57', cover: websiteCover, match: /网站/ },
  { key: 'work', name: '作品 / 资源', code: 'WORK', tint: '#a0664f', cover: workCover, match: /作品|资源|数据/ },
]

const FALLBACK: CategoryMeta = { key: 'other', name: '技术观察', code: 'MISC', tint: '#6c6a64', cover: workCover }

/** Matches content keywords when the title carries no 【xx自荐】 prefix. */
const KEYWORD_FALLBACK: Array<[RegExp, string]> = [
  [/开源|github\.com/i, 'open'],
  [/网站|在线|https?:\/\/(?!github)/i, 'website'],
  [/macOS|Windows|App|客户端/i, 'software'],
  [/工具|插件|CLI/i, 'tool'],
]

const parseCache = new Map<number, { prefix: string; cleanTitle: string; category: CategoryMeta }>()

export function parseArticle(article: ArticleItem) {
  const cached = parseCache.get(article.id)
  if (cached) return cached

  const match = article.title.match(PREFIX_RE)
  const prefix = match?.[1]?.trim() ?? ''
  const cleanTitle = match ? article.title.slice(match[0].length).trim() || article.title : article.title

  let category = prefix ? CATEGORIES.find(c => c.match.test(prefix)) : undefined
  if (!category) {
    const text = `${article.title}\n${article.content ?? ''}`
    const key = KEYWORD_FALLBACK.find(([re]) => re.test(text))?.[1]
    category = CATEGORIES.find(c => c.key === key)
  }

  const result = { prefix, cleanTitle, category: category ?? FALLBACK }
  parseCache.set(article.id, result)
  return result
}

/** Titles like 【已撤回】 are withdrawn submissions and should not be listed. */
export function isWithdrawn(article: ArticleItem) {
  return /撤回/.test(parseArticle(article).prefix)
}

export function getFirstImage(content: string | null): string | null {
  if (!content) return null
  const isValid = (url: string) => url.includes('assets/') || url.startsWith('http')
  for (const m of content.matchAll(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)) {
    if (isValid(m[1])) return m[1]
  }
  for (const m of content.matchAll(/<img[^>]+src="([^">]+)"/g)) {
    if (isValid(m[1])) return m[1]
  }
  return null
}

/** Template lead-ins that carry no information in an excerpt. */
const LEAD_IN_RE = /^[-*\s]*(项目名称|项目地址|项目链接|开源地址|开源仓库|GitHub\s*仓库|仓库地址|网站地址|官网|地址|链接|一句话介绍)\s*[:：]\s*/i

export function getExcerpt(content: string | null, maxLength = 120) {
  if (!content) return ''
  const paragraphs = content
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`/g, '')
    .replace(/#+ /g, '')
    .replace(/\*\*/g, '')
    .split('\n')
    .map(p => p.trim().replace(LEAD_IN_RE, '').trim())
    .filter(p => p.length > 0 && !p.includes('---'))
    .filter(p => !/^(https?:\/\/\S+|[\w.-]+\.\w+\/\S*)$/.test(p))

  const keywords = ['介绍', '简介', '概述', '背景', '主要', '核心', '特点', '功能', '是一']
  const pick = paragraphs.find(p => p.length > 30 && keywords.some(k => p.includes(k)))
    || paragraphs.find(p => p.length > 30)
    || paragraphs.find(p => p.length > 8)
    || ''
  return pick.length > maxLength ? `${pick.slice(0, maxLength)}…` : pick
}

export function getReadingMinutes(content: string | null) {
  const text = (content || '')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, '')
  return Math.max(1, Math.ceil(text.length / 500))
}

const TAG_CANDIDATES = ['AI', 'Agent', 'MCP', 'macOS', 'Windows', 'Vue', 'React', 'Python', 'Rust', 'Go', 'Claude', 'GPT', 'CLI', 'PWA']

export function getTags(article: ArticleItem, limit = 2) {
  const tags = new Set<string>(article.labels.slice(0, limit))
  const text = `${article.title} ${article.content ?? ''}`
  for (const tag of TAG_CANDIDATES) {
    if (tags.size >= limit) break
    const re = new RegExp(`(^|[^A-Za-z])${tag}([^A-Za-z]|$)`, tag === 'Go' ? '' : 'i')
    if (re.test(text)) tags.add(tag)
  }
  return Array.from(tags)
}

export function getArticleNumber(id: number) {
  return String(id).slice(-3).padStart(3, '0')
}
