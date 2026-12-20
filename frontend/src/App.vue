<script setup lang="ts">
import { computed, nextTick, provide, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Sun,
  Moon,
  Menu,
  House,
  Star,
  Search,
  X,
  CornerDownLeft,
} from 'lucide-vue-next'
import rawArticles from './data/articles.json'
import logoLight from './assets/brand/logo-light.png'
import logoDark from './assets/brand/logo-dark.png'
import { type ArticleItem, isWithdrawn, parseArticle } from './utils/article'

const route = useRoute()
const router = useRouter()

const mobileMenuOpen = ref(false)
const mobileSearchOpen = ref(false)
const isDark = ref(false)
const searchQuery = ref('')
const showSuggestions = ref(false)
const selectedSuggestionIndex = ref(-1)
const searchInput = ref<HTMLInputElement | null>(null)

provide('iohubSearchQuery', searchQuery)

const articles = (rawArticles as ArticleItem[]).filter(article => !isWithdrawn(article))

/* ---------- Search ⇄ URL (?q=) ---------- */

// Only the home route owns `q`; the article route must not clear the home filter.
watch(
  () => route.query.q,
  q => {
    if (route.name !== 'home') return
    const next = typeof q === 'string' ? q : ''
    if (next !== searchQuery.value) searchQuery.value = next
  },
  { immediate: true }
)

let syncTimer: number | undefined
watch(searchQuery, value => {
  selectedSuggestionIndex.value = -1
  window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    const q = value.trim() || undefined
    if (route.name === 'home') {
      if ((route.query.q || undefined) !== q) {
        router.replace({ query: { ...route.query, q } })
      }
    } else if (q && document.activeElement === searchInput.value) {
      // Typing in the header while reading an article takes you to the results.
      router.push({ name: 'home', query: { q } })
    }
  }, 200)
})

/* ---------- Suggestions: matching articles ---------- */

const searchSuggestions = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return []
  return articles
    .filter(article => article.title.toLowerCase().includes(query))
    .slice(0, 6)
    .map(article => {
      const { cleanTitle, category } = parseArticle(article)
      return { id: article.id, title: cleanTitle, category }
    })
})

const clearSearch = () => {
  searchQuery.value = ''
  searchInput.value?.focus()
}

const openArticle = (id: number) => {
  showSuggestions.value = false
  selectedSuggestionIndex.value = -1
  mobileSearchOpen.value = false
  searchInput.value?.blur()
  router.push({ name: 'article', params: { id } })
}

const hideSuggestions = () => {
  window.setTimeout(() => {
    showSuggestions.value = false
    selectedSuggestionIndex.value = -1
  }, 160)
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!))

const highlightSuggestion = (text: string) => {
  const safe = escapeHtml(text)
  const query = searchQuery.value.trim()
  if (!query) return safe
  const escaped = escapeHtml(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return safe.replace(new RegExp(`(${escaped})`, 'gi'), '<mark class="io-search-mark">$1</mark>')
}

const handleSearchKeydown = (event: KeyboardEvent) => {
  const list = searchSuggestions.value
  switch (event.key) {
    case 'ArrowDown':
      if (!list.length) return
      event.preventDefault()
      showSuggestions.value = true
      selectedSuggestionIndex.value = Math.min(selectedSuggestionIndex.value + 1, list.length - 1)
      break
    case 'ArrowUp':
      if (!list.length) return
      event.preventDefault()
      selectedSuggestionIndex.value = Math.max(selectedSuggestionIndex.value - 1, -1)
      break
    case 'Enter':
      event.preventDefault()
      if (showSuggestions.value && selectedSuggestionIndex.value >= 0) {
        openArticle(list[selectedSuggestionIndex.value].id)
      } else {
        // Plain Enter: close the dropdown and show the full result list on the home page.
        const q = searchQuery.value.trim() || undefined
        showSuggestions.value = false
        mobileSearchOpen.value = false
        searchInput.value?.blur()
        if (route.name !== 'home') router.push({ name: 'home', query: { q } })
      }
      break
    case 'Escape':
      if (showSuggestions.value && list.length) {
        showSuggestions.value = false
        selectedSuggestionIndex.value = -1
      } else {
        mobileSearchOpen.value = false
        searchInput.value?.blur()
      }
      break
  }
}

/* ---------- Mobile search / menu ---------- */

const toggleMobileSearch = async () => {
  mobileSearchOpen.value = !mobileSearchOpen.value
  mobileMenuOpen.value = false
  if (mobileSearchOpen.value) {
    await nextTick()
    searchInput.value?.focus()
  }
}

const toggleMobileMenu = () => {
  mobileMenuOpen.value = !mobileMenuOpen.value
  if (mobileMenuOpen.value) mobileSearchOpen.value = false
}

watch(() => route.fullPath, () => {
  mobileMenuOpen.value = false
})

/* ---------- Global shortcuts: ⌘K / Ctrl+K / "/" focus search ---------- */

const handleGlobalKeydown = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null
  const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  if ((event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing)) {
    event.preventDefault()
    if (window.matchMedia('(max-width: 820px)').matches) mobileSearchOpen.value = true
    nextTick(() => {
      searchInput.value?.focus()
      searchInput.value?.select()
    })
  } else if (event.key === 'Escape' && mobileMenuOpen.value) {
    mobileMenuOpen.value = false
  }
}

/* ---------- Theme ---------- */

const applyTheme = (theme: 'dark' | 'light') => {
  isDark.value = theme === 'dark'
  document.documentElement.setAttribute('data-theme', theme)
}

const toggleTheme = () => {
  const theme = isDark.value ? 'light' : 'dark'
  applyTheme(theme)
  localStorage.setItem('theme', theme)
}

const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
const handleSchemeChange = (e: MediaQueryListEvent) => {
  if (!localStorage.getItem('theme')) applyTheme(e.matches ? 'dark' : 'light')
}

onMounted(() => {
  const saved = localStorage.getItem('theme')
  applyTheme(saved === 'dark' || (!saved && colorSchemeQuery.matches) ? 'dark' : 'light')
  colorSchemeQuery.addEventListener('change', handleSchemeChange)
  window.addEventListener('keydown', handleGlobalKeydown)
})

onBeforeUnmount(() => {
  colorSchemeQuery.removeEventListener('change', handleSchemeChange)
  window.removeEventListener('keydown', handleGlobalKeydown)
})
</script>

<template>
  <div id="app">
    <nav class="io-site-header" aria-label="主导航">
      <div class="io-nav-inner">
        <div class="io-brand-wrap">
          <router-link to="/" class="io-brand" aria-label="IOHub 首页">
            <span class="io-logo-mark" aria-hidden="true">
              <img :src="isDark ? logoDark : logoLight" alt="" width="36" height="36">
            </span>
            <span class="io-brand-copy">
              <span class="io-brand-main">IOHub</span>
              <span class="io-brand-sub mono">GITHUB WEEKLY</span>
            </span>
          </router-link>
        </div>

        <div class="io-nav-search" :class="{ 'mobile-open': mobileSearchOpen }" role="search">
          <div class="io-global-search" :class="{ active: showSuggestions && searchSuggestions.length }">
            <Search class="io-search-icon" aria-hidden="true" />
            <input
              ref="searchInput"
              v-model="searchQuery"
              type="search"
              placeholder="搜索项目、工具、关键词…"
              aria-label="搜索文章"
              role="combobox"
              aria-autocomplete="list"
              aria-controls="io-search-listbox"
              :aria-expanded="showSuggestions && searchSuggestions.length > 0"
              :aria-activedescendant="selectedSuggestionIndex >= 0 ? `io-search-option-${selectedSuggestionIndex}` : undefined"
              enterkeyhint="search"
              @focus="showSuggestions = true"
              @input="showSuggestions = true"
              @blur="hideSuggestions"
              @keydown="handleSearchKeydown"
            >
            <kbd v-if="!searchQuery" class="io-search-kbd mono" aria-hidden="true">/</kbd>
            <button
              v-if="searchQuery"
              type="button"
              class="io-search-clear"
              aria-label="清除搜索"
              title="清除搜索"
              @mousedown.prevent
              @click="clearSearch"
            >
              <X :size="16" />
            </button>

            <div
              v-if="showSuggestions && searchSuggestions.length"
              id="io-search-listbox"
              class="io-search-suggestions"
              role="listbox"
              aria-label="匹配的文章"
            >
              <button
                v-for="(item, index) in searchSuggestions"
                :id="`io-search-option-${index}`"
                :key="item.id"
                type="button"
                role="option"
                :aria-selected="selectedSuggestionIndex === index"
                :class="['io-search-option', { active: selectedSuggestionIndex === index }]"
                @mousedown.prevent="openArticle(item.id)"
              >
                <span class="io-search-option-cat" :style="{ color: item.category.tint }">{{ item.category.name }}</span>
                <span class="io-search-option-title" v-html="highlightSuggestion(item.title)"></span>
              </button>
              <div class="io-search-hint mono">
                <CornerDownLeft :size="12" aria-hidden="true" /> 回车查看全部结果
              </div>
            </div>
          </div>
        </div>

        <div class="io-nav-actions">
          <button
            type="button"
            class="io-icon-button"
            :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
            :title="isDark ? '切换到浅色模式' : '切换到深色模式'"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" :size="20" />
            <Moon v-else :size="20" />
          </button>
          <a
            href="https://github.com/inshub/iohub"
            target="_blank"
            rel="noopener noreferrer"
            class="io-icon-button"
            aria-label="在 GitHub 上 Star"
            title="在 GitHub 上 Star"
          >
            <Star :size="20" />
          </a>
        </div>

        <div class="io-mobile-actions">
          <button
            type="button"
            class="io-icon-button"
            :aria-label="mobileSearchOpen ? '关闭搜索' : '搜索'"
            :aria-expanded="mobileSearchOpen"
            @click="toggleMobileSearch"
          >
            <X v-if="mobileSearchOpen" :size="20" />
            <Search v-else :size="20" />
          </button>
          <button
            type="button"
            class="io-icon-button"
            aria-label="打开菜单"
            aria-controls="io-mobile-menu"
            :aria-expanded="mobileMenuOpen"
            @click="toggleMobileMenu"
          >
            <X v-if="mobileMenuOpen" :size="20" />
            <Menu v-else :size="20" />
          </button>
        </div>
      </div>

      <div id="io-mobile-menu" class="io-mobile-menu" :class="{ open: mobileMenuOpen }">
        <div class="io-mobile-panel">
          <router-link to="/" class="io-mobile-item">
            <House :size="18" />
            <span>首页</span>
          </router-link>
          <button type="button" class="io-mobile-item" @click="toggleTheme">
            <Sun v-if="isDark" :size="18" />
            <Moon v-else :size="18" />
            <span>{{ isDark ? '浅色模式' : '深色模式' }}</span>
          </button>
          <div class="io-mobile-rule"></div>
          <a href="https://github.com/inshub/iohub" target="_blank" rel="noopener noreferrer" class="io-mobile-item">
            <Star :size="18" />
            <span>Star on GitHub</span>
          </a>
        </div>
      </div>
    </nav>
    <div v-if="mobileMenuOpen" class="io-mobile-scrim" aria-hidden="true" @click="mobileMenuOpen = false"></div>

    <main class="io-main-shell">
      <router-view v-slot="{ Component }">
        <keep-alive include="Home">
          <component :is="Component" />
        </keep-alive>
      </router-view>
    </main>

    <footer class="io-footer">
      <div class="io-footer-inner">
        <div class="io-footer-brand">
          <img :src="logoDark" alt="" width="28" height="28">
          <div>
            <p class="io-footer-name">IOHub</p>
            <p class="io-footer-tag">每周精选开源项目与工具</p>
          </div>
        </div>
        <nav class="io-footer-links" aria-label="站点链接">
          <a href="https://github.com/ruanyf/weekly/issues" target="_blank" rel="noopener noreferrer">投稿 / 自荐</a>
          <a href="https://github.com/inshub/iohub" target="_blank" rel="noopener noreferrer">源代码</a>
          <a href="https://github.com/inshub/iohub/issues" target="_blank" rel="noopener noreferrer">反馈问题</a>
        </nav>
        <p class="io-footer-note">
          内容同步自 <a href="https://github.com/ruanyf/weekly" target="_blank" rel="noopener noreferrer">ruanyf/weekly</a> Issue 区，版权归原作者所有。
        </p>
      </div>
    </footer>
  </div>
</template>
