import { createRouter, createWebHashHistory } from 'vue-router'
import Home from '../views/Home.vue'
import Article from '../views/Article.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: Home
    },
    {
      path: '/article/:id',
      name: 'article',
      component: Article,
      props: true
    }
  ],
  scrollBehavior(to, from, savedPosition) {
    // Back/forward: restore where the reader was (Home is kept alive, so its list is still rendered).
    if (savedPosition) return savedPosition
    // Filtering on the home page only rewrites the query string — keep the current position.
    if (to.name === 'home' && from.name === 'home') return false
    return { top: 0 }
  }
})

export default router 