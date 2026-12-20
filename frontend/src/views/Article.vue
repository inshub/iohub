<template>
  <div :class="['io-article-page', { 'has-toc': toc.length >= 3 }]">
    <div class="io-read-progress" aria-hidden="true">
      <span :style="{ transform: `scaleX(${readProgress})` }"></span>
    </div>
    <div v-if="article" class="io-article-detail">
      <div class="io-article-backbar">
        <button type="button" class="io-soft-button" @click="goBack">
          <ArrowLeft class="io-button-icon" aria-hidden="true" />
          返回列表
        </button>
      </div>

      <div class="io-article-layout">
      <div class="io-article-col">
      <article class="io-article-frame" :style="articleFrameStyle">
        <div class="io-article-main">
          <header class="io-article-hero">
            <div class="io-article-head">
              <div class="io-article-kicker mono">
                {{ articleCategory.name }} · № {{ articleNumber }} · {{ readingMinutes }} 分钟阅读
              </div>
              <h1>{{ parsed.cleanTitle }}</h1>
              <p v-if="articleExcerpt">{{ articleExcerpt }}</p>
              <div class="io-article-meta-row">
                <div class="io-article-meta">
                  <span>{{ formatDate(article.created_at) }}</span>
                  <span v-for="label in articleTags" :key="label" class="io-tag-chip">
                    {{ label }}
                  </span>
                </div>
                <div class="io-article-actions">
                  <a
                    v-if="projectLink"
                    :href="projectLink.href"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="io-primary-button"
                  >
                    <Github v-if="projectLink.isGithub" class="io-button-icon" aria-hidden="true" />
                    <Globe v-else class="io-button-icon" aria-hidden="true" />
                    {{ projectLink.label }}
                  </a>
                  <a :href="article.url" target="_blank" rel="noopener noreferrer" class="io-source-link">
                    查看原文
                    <ExternalLink class="io-button-icon" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </header>

          <div class="io-prose-card">
            <div ref="markdownEl" class="io-markdown" v-html="rendered.html" @click="handleMarkdownClick"></div>
          </div>
        </div>
      </article>

      <nav v-if="newer || older" class="io-article-pager" aria-label="更多文章">
        <router-link
          v-if="newer"
          :to="{ name: 'article', params: { id: newer.article.id } }"
          class="io-pager-link prev"
        >
          <span class="io-pager-label mono"><ArrowLeft :size="14" aria-hidden="true" /> 上一篇</span>
          <span class="io-pager-cat" :style="{ color: newer.category.tint }">{{ newer.category.name }}</span>
          <span class="io-pager-title">{{ newer.title }}</span>
        </router-link>
        <span v-else aria-hidden="true"></span>
        <router-link
          v-if="older"
          :to="{ name: 'article', params: { id: older.article.id } }"
          class="io-pager-link next"
        >
          <span class="io-pager-label mono">下一篇 <ArrowRight :size="14" aria-hidden="true" /></span>
          <span class="io-pager-cat" :style="{ color: older.category.tint }">{{ older.category.name }}</span>
          <span class="io-pager-title">{{ older.title }}</span>
        </router-link>
      </nav>

      <section v-if="related.length" class="io-related" aria-labelledby="io-related-title">
        <h2 id="io-related-title">同类推荐 · {{ articleCategory.name }}</h2>
        <div class="io-related-list">
          <router-link
            v-for="item in related"
            :key="item.article.id"
            :to="{ name: 'article', params: { id: item.article.id } }"
            class="io-related-item"
          >
            <img :src="item.cover" alt="" loading="lazy" decoding="async" @error="onRelatedCoverError(item, $event)">
            <span>{{ item.title }}</span>
          </router-link>
        </div>
      </section>
      </div>

      <aside v-if="toc.length >= 3" class="io-toc" aria-label="文章目录">
        <p class="io-toc-title mono">目录</p>
        <a
          v-for="item in toc"
          :key="item.id"
          :href="`#${item.id}`"
          :class="['io-toc-link', `level-${item.level}`, { active: activeHeading === item.id }]"
          @click.prevent="scrollToHeading(item.id)"
        >{{ item.text }}</a>
      </aside>
      </div>

      <div
        v-if="previewImage"
        class="io-lightbox"
        role="dialog"
        aria-modal="true"
        aria-label="图片预览"
        @click="closePreview"
      >
        <button type="button" class="io-lightbox-close" aria-label="关闭预览" @click.stop="closePreview">
          <X :size="20" />
        </button>
        <img :src="previewImage" alt="预览图片" @click.stop>
      </div>
    </div>

    <div v-else class="io-empty-state">
      <FileQuestion class="io-empty-icon" aria-hidden="true" />
      <h2>文章未找到</h2>
      <p>抱歉，您访问的文章不存在或已被移除。</p>
      <router-link to="/" class="io-primary-button">
        <Home class="io-button-icon" aria-hidden="true" />
        返回首页
      </router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, reactive } from 'vue'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, ExternalLink, FileQuestion, Github, Globe, Home, X } from 'lucide-vue-next'
import rawArticles from '../data/articles.json'
import {
  type ArticleItem,
  getArticleNumber,
  getExcerpt,
  getFirstImage,
  getReadingMinutes,
  getTags,
  isWithdrawn,
  parseArticle,
} from '../utils/article'

const props = defineProps<{
  id: string
}>()

const router = useRouter()

// Newest first, same order as the home feed.
const articles = (rawArticles as ArticleItem[]).filter(item => !isWithdrawn(item))

const currentIndex = computed(() => articles.findIndex(a => a.id === parseInt(props.id, 10)))

const article = computed<ArticleItem | undefined>(() =>
  currentIndex.value >= 0
    ? articles[currentIndex.value]
    : (rawArticles as ArticleItem[]).find(a => a.id === parseInt(props.id, 10))
)

const toPagerItem = (item: ArticleItem | undefined) => {
  if (!item) return null
  const { cleanTitle, category } = parseArticle(item)
  return { article: item, title: cleanTitle, category }
}

const newer = computed(() => currentIndex.value > 0 ? toPagerItem(articles[currentIndex.value - 1]) : null)
const older = computed(() => currentIndex.value >= 0 ? toPagerItem(articles[currentIndex.value + 1]) : null)

/** Go back to the list the reader came from (keeps filters + scroll); fall back to home on direct visits. */
const goBack = () => {
  const back = window.history.state?.back as string | null | undefined
  if (back && !back.startsWith('/article/')) {
    router.back()
  } else {
    router.push({ name: 'home' })
  }
}

const formatDate = (dateStr: string) =>
  new Date(dateStr).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })

const parsed = computed(() => article.value
  ? parseArticle(article.value)
  : { prefix: '', cleanTitle: '', category: { key: 'other', name: '技术观察', code: 'MISC', tint: '#6c6a64', cover: '' } })

const articleCategory = computed(() => parsed.value.category)

const articleFrameStyle = computed(() => ({ '--tint': articleCategory.value.tint }))

const articleNumber = computed(() => article.value ? getArticleNumber(article.value.id) : '000')

const readingMinutes = computed(() => getReadingMinutes(article.value?.content ?? null))

const articleTags = computed(() => article.value ? getTags(article.value, 3) : [])

/** The lead paragraph is shown in the hero only when it is not just the body's first line repeated. */
const articleExcerpt = computed(() => {
  if (!article.value) return ''
  const content = article.value.content ?? ''
  const excerpt = getExcerpt(content)
  if (!excerpt) return ''
  // The excerpt is lifted from the body; only show it when that paragraph sits far below the fold.
  const position = content.indexOf(excerpt.replace(/…$/, '').slice(0, 40))
  return position >= 0 && position < 600 ? '' : excerpt
})

/** First repository (or project site) linked in the post — the thing readers actually want to open. */
const projectLink = computed(() => {
  const content = article.value?.content ?? ''
  const urls = Array.from(content.matchAll(/https?:\/\/[^\s)\]>"'`，。；）]+/g), m => m[0].replace(/[.,;:]+$/, ''))
  const isAsset = (url: string) =>
    /\.(png|jpe?g|gif|webp|svg|mp4|mov)(\?|$)/i.test(url) ||
    /github\.com\/(user-attachments|[^/]+\/[^/]+\/(issues|pull|assets))\b/i.test(url) ||
    /githubusercontent\.com/i.test(url)

  const repo = urls.find(url => /^https?:\/\/github\.com\/[\w.-]+\/[\w.-]+/i.test(url) && !isAsset(url))
  if (repo) {
    const href = repo.match(/^https?:\/\/github\.com\/[\w.-]+\/[\w.-]+/i)![0].replace(/\.git$/, '')
    return { href, label: 'GitHub 仓库', isGithub: true }
  }
  const site = urls.find(url => !isAsset(url) && !/github\.com/i.test(url))
  return site ? { href: site, label: '访问项目', isGithub: false } : null
})

marked.setOptions({ breaks: true, gfm: true })

type TocItem = { id: string; text: string; level: number }

const decodeEntities = (html: string) => {
  const el = document.createElement('textarea')
  el.innerHTML = html
  return el.value
}

const rendered = computed(() => {
  const raw = article.value?.content
  if (!raw) return { html: '', toc: [] as TocItem[] }
  // Submitters sometimes paste "- - - item"; collapse stacked bullets so lists don't staircase.
  const content = raw.replace(/^(\s*)(?:[-*+]\s+){2,}(?=\S)/gm, '$1- ')
  // Posts come from user-submitted issues: always sanitize before v-html.
  const clean = DOMPurify.sanitize(marked.parse(content, { async: false }) as string)

  const toc: TocItem[] = []
  const html = clean
    .replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_, level: string, inner: string) => {
      const id = `sec-${toc.length + 1}`
      const text = decodeEntities(inner.replace(/<[^>]+>/g, '')).replace(/[:：]\s*$/, '').trim()
      if (text) toc.push({ id, text, level: Number(level) })
      return `<h${level} id="${id}">${inner}</h${level}>`
    })
    .replace(/<img\s/g, '<img class="io-markdown-image" loading="lazy" decoding="async" ')
    .replace(/<a\s+href="(https?:)/g, '<a target="_blank" rel="noopener noreferrer" href="$1')
  return { html, toc }
})

const toc = computed(() => rendered.value.toc)

/* ---------- Related: same category, nearest in time ---------- */

const related = computed(() => {
  if (!article.value) return []
  const key = articleCategory.value.key
  const skip = new Set([article.value.id, newer.value?.article.id, older.value?.article.id])
  return articles
    .filter(item => !skip.has(item.id) && parseArticle(item).category.key === key)
    .slice(0, 3)
    .map(item => {
      const { cleanTitle, category } = parseArticle(item)
      return reactive({ article: item, title: cleanTitle, cover: getFirstImage(item.content) || category.cover, fallback: category.cover })
    })
})

const onRelatedCoverError = (item: { cover: string; fallback: string }, event: Event) => {
  if (item.cover === item.fallback) return
  item.cover = item.fallback
  ;(event.target as HTMLImageElement).src = item.fallback
}

/* ---------- Reading progress + active heading ---------- */

const markdownEl = ref<HTMLElement | null>(null)
const readProgress = ref(0)
const activeHeading = ref('')
const HEADER_OFFSET = 96

let rafId = 0
const updateReading = () => {
  rafId = 0
  const el = markdownEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const total = rect.height - window.innerHeight + HEADER_OFFSET
  readProgress.value = total > 0 ? Math.min(1, Math.max(0, (HEADER_OFFSET - rect.top) / total)) : 1

  let current = ''
  for (const item of toc.value) {
    const heading = document.getElementById(item.id)
    if (heading && heading.getBoundingClientRect().top <= HEADER_OFFSET + 24) current = item.id
  }
  activeHeading.value = current
}
const onScroll = () => {
  if (!rafId) rafId = requestAnimationFrame(updateReading)
}

const scrollToHeading = (id: string) => {
  const heading = document.getElementById(id)
  if (!heading) return
  window.scrollTo({ top: heading.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET + 8, behavior: 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  nextTick(updateReading)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  if (rafId) cancelAnimationFrame(rafId)
})

/* ---------- Image lightbox ---------- */

const previewImage = ref<string | null>(null)

const openPreview = (src: string) => {
  previewImage.value = src
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', handleLightboxKey)
}

const closePreview = () => {
  previewImage.value = null
  document.body.style.overflow = ''
  window.removeEventListener('keydown', handleLightboxKey)
}

function handleLightboxKey(event: KeyboardEvent) {
  if (event.key === 'Escape') closePreview()
}

const handleMarkdownClick = (event: MouseEvent) => {
  const target = event.target as HTMLElement
  if (target.tagName === 'IMG' && !target.closest('a')) {
    openPreview((target as HTMLImageElement).src)
  }
}

watch(() => props.id, () => {
  if (previewImage.value) closePreview()
  nextTick(updateReading)
})

onBeforeUnmount(closePreview)
</script>
