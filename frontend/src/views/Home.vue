<template>
  <div class="io-home">
    <section class="io-content-section">
      <header v-if="!searchQuery.trim()" class="io-hero">
        <div class="io-hero-copy">
          <p class="io-hero-kicker mono">GITHUB WEEKLY · 每 6 小时自动同步</p>
          <h1>每周精选开源项目与工具</h1>
          <p class="io-hero-dek">
            聚合
            <a href="https://github.com/ruanyf/weekly/issues" target="_blank" rel="noopener noreferrer">阮一峰《科技爱好者周刊》</a>
            Issue 区的推荐与自荐，按分类整理，方便浏览与检索。
          </p>
        </div>
        <dl class="io-hero-stats">
          <div><dt>收录</dt><dd class="mono">{{ allCards.length }}</dd></div>
          <div><dt>开源项目</dt><dd class="mono">{{ openSourceCount }}</dd></div>
          <div><dt>最近更新</dt><dd class="mono">{{ lastUpdated }}</dd></div>
        </dl>
      </header>

      <div class="articles-main">
        <div class="io-cat-bar" role="tablist" aria-label="按分类筛选">
          <button
            v-for="tab in categoryTabs"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="activeCategory === tab.key"
            :class="['io-cat-tab', { active: activeCategory === tab.key }]"
            :style="tab.tint ? { '--tint': tab.tint } : undefined"
            :disabled="tab.count === 0 && activeCategory !== tab.key"
            @click="setCategory(tab.key)"
          >
            <span v-if="tab.tint" class="io-cat-dot" aria-hidden="true"></span>
            {{ tab.name }}
            <span class="io-cat-count mono">{{ tab.count }}</span>
          </button>
        </div>

        <div v-if="filteredArticles.length === 0" class="io-empty-state io-home-empty">
          <img :src="emptySearchArt" alt="" class="io-empty-art" width="240" height="180">
          <h2>没有找到匹配内容</h2>
          <p>换一个关键词或分类，或清空筛选查看全部精选内容。</p>
          <button type="button" class="io-soft-button" @click="resetFilters">清空筛选</button>
        </div>

        <!-- 文章列表 -->
        <div v-else class="io-card-grid">
          <article
            v-for="(card, index) in cards"
            :key="card.article.id"
            :class="['io-article-card', card.photo ? 'has-photo' : 'has-illustration']"
            :style="{ '--tint': card.category.tint }"
            :aria-labelledby="`article-title-${card.article.id}`"
          >
            <router-link
              :to="{ name: 'article', params: { id: card.article.id }}"
              class="io-card-cover"
              tabindex="-1"
              aria-hidden="true"
            >
              <img
                class="io-cover-img"
                :src="card.photo || card.category.cover"
                alt=""
                :loading="index < 6 ? 'eager' : 'lazy'"
                decoding="async"
                @error="onCoverError(card, $event)"
              >
              <span class="io-cover-cat">
                <span class="io-cover-square" aria-hidden="true"></span>
                {{ card.category.name }}
              </span>
              <span v-if="hasWeeklyLabel(card.article)" class="io-access">weekly</span>
            </router-link>

            <div class="io-card-body">
              <h3 :id="`article-title-${card.article.id}`" :title="card.article.title">
                <router-link :to="{ name: 'article', params: { id: card.article.id }}">
                  {{ card.title }}
                </router-link>
              </h3>
              <p class="io-card-dek">{{ card.excerpt }}</p>
            </div>

            <div class="io-card-foot">
              <span class="io-foot-tags">
                <span v-for="tag in card.tags" :key="tag" class="io-tag-chip">{{ tag }}</span>
              </span>
              <span class="io-foot-right mono">
                № {{ card.number }} · {{ formatShortDate(card.article.created_at) }}
                <ArrowRight class="io-foot-arrow" aria-hidden="true" />
              </span>
            </div>
          </article>
        </div>

        <div v-if="filteredArticles.length > 0" class="io-feed-more">
          <button
            v-if="remaining > 0"
            type="button"
            class="io-soft-button io-load-more"
            @click="loadMore"
          >
            加载更多 <span class="mono">（还有 {{ remaining }} 篇）</span>
          </button>
          <div v-else class="io-feed-complete mono">
            {{ feedSummary }}
          </div>
        </div>
      </div>
    </section>

    <button
      v-show="showBackTop"
      class="io-back-top"
      type="button"
      aria-label="回到顶部"
      title="回到顶部"
      @click="scrollToTop"
    >
      <ArrowUp class="io-back-top-icon" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref, onMounted, onBeforeUnmount, reactive, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, ArrowUp } from 'lucide-vue-next'
import rawArticles from '../data/articles.json'
import emptySearchArt from '../assets/brand/empty-search.webp'
import {
  type ArticleItem,
  type CategoryMeta,
  getArticleNumber,
  getExcerpt,
  getFirstImage,
  getTags,
  isWithdrawn,
  parseArticle,
} from '../utils/article'

type Card = {
  article: ArticleItem
  title: string
  category: CategoryMeta
  photo: string | null
  excerpt: string
  tags: string[]
  number: string
}

const articles = (rawArticles as ArticleItem[]).filter(article => !isWithdrawn(article))

// Pre-compute per-card display data once instead of re-parsing markdown on every render.
const allCards: Card[] = articles.map(article => {
  const { cleanTitle, category } = parseArticle(article)
  return reactive({
    article,
    title: cleanTitle,
    category,
    photo: getFirstImage(article.content),
    excerpt: getExcerpt(article.content),
    tags: getTags(article),
    number: getArticleNumber(article.id),
  })
})

const fallbackSearchQuery = ref('')
const searchQuery = inject<Ref<string>>('iohubSearchQuery', fallbackSearchQuery)

const showBackTop = ref(false)

const route = useRoute()
const router = useRouter()

/* ---------- Search + category filters (category lives in ?cat=) ---------- */

const searchMatches = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return allCards
  return allCards.filter(card =>
    card.article.title.toLowerCase().includes(query) ||
    (card.article.content || '').toLowerCase().includes(query)
  )
})

const activeCategory = ref('all')

// Home is kept alive; ignore the article route's query so the filter survives a round trip.
watch(
  () => route.query.cat,
  cat => {
    if (route.name !== 'home') return
    activeCategory.value = typeof cat === 'string' && cat ? cat : 'all'
  },
  { immediate: true }
)

const setCategory = (key: string) => {
  if (key === activeCategory.value) return
  activeCategory.value = key
  router.replace({ query: { ...route.query, cat: key === 'all' ? undefined : key } })
  if (window.scrollY > 0) window.scrollTo({ top: 0 })
}

const resetFilters = () => {
  searchQuery.value = ''
  activeCategory.value = 'all'
  router.replace({ query: {} })
}

const categoryTabs = computed(() => {
  const counts = new Map<string, { meta: CategoryMeta; count: number }>()
  for (const card of allCards) {
    if (!counts.has(card.category.key)) counts.set(card.category.key, { meta: card.category, count: 0 })
  }
  for (const card of searchMatches.value) counts.get(card.category.key)!.count++
  const tabs = Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.meta.name.localeCompare(b.meta.name))
    .map(({ meta, count }) => ({ key: meta.key, name: meta.name, tint: meta.tint, count }))
  return [{ key: 'all', name: '全部', tint: '', count: searchMatches.value.length }, ...tabs]
})

const filteredArticles = computed(() =>
  activeCategory.value === 'all'
    ? searchMatches.value
    : searchMatches.value.filter(card => card.category.key === activeCategory.value)
)

/* ---------- Pagination ---------- */

const PAGE_SIZE = 24
const visibleCount = ref(PAGE_SIZE)

watch([searchQuery, activeCategory], () => {
  visibleCount.value = PAGE_SIZE
})

const cards = computed(() => filteredArticles.value.slice(0, visibleCount.value))
const remaining = computed(() => Math.max(0, filteredArticles.value.length - visibleCount.value))

const loadMore = () => {
  visibleCount.value += PAGE_SIZE
}

const feedSummary = computed(() => {
  const tab = categoryTabs.value.find(t => t.key === activeCategory.value)
  const scope = activeCategory.value === 'all' ? '全部' : tab?.name ?? ''
  const query = searchQuery.value.trim()
  return `${query ? `「${query}」· ` : ''}${scope} · 共 ${filteredArticles.value.length} 篇`
})

const scrollToTop = () => {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

/** Broken external screenshots fall back to the category illustration. */
const onCoverError = (card: Card, event: Event) => {
  if (!card.photo) return
  card.photo = null
  ;(event.target as HTMLImageElement).src = card.category.cover
}

const hasWeeklyLabel = (article: ArticleItem) =>
  article.labels.some(label => label.toLowerCase() === 'weekly')

const openSourceCount = allCards.filter(card => card.category.key === 'open').length

const lastUpdated = (() => {
  const latest = Math.max(...allCards.map(card => new Date(card.article.created_at).getTime()))
  return Number.isFinite(latest) ? formatShortDate(new Date(latest).toISOString()) : '—'
})()

function formatShortDate(dateStr: string) {
  const date = new Date(dateStr)
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const handleWindowScroll = () => {
  showBackTop.value = (window.pageYOffset || document.documentElement.scrollTop) > 520
}

onMounted(() => {
  window.addEventListener('scroll', handleWindowScroll, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleWindowScroll)
})
</script>
