import { useEffect, useMemo, useState } from 'react'
import { CONFLICTS } from './conflicts.js'
import { FEED_PATH, feedUpdatedAt, mergeFeed } from './feed.js'

/**
 * 화면에 쓸 분쟁 목록. 처음에는 정적 데이터로 바로 그리고,
 * 뉴스 피드를 받아 오면 합친 목록으로 바꾼다. 피드를 못 받으면 정적 데이터가 그대로 남는다.
 * @returns {{ conflicts: import('./conflicts.js').Conflict[], updatedAt: string | null }} updatedAt: 피드 갱신 시각
 */
export default function useConflicts() {
  const [feed, setFeed] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch(import.meta.env.BASE_URL + FEED_PATH, { signal: controller.signal, cache: 'no-cache' })
      .then((response) => (response.ok ? response.json() : null))
      .then(setFeed)
      .catch(() => {}) // 파일이 없거나 JSON이 아니면 정적 데이터로 둔다
    return () => controller.abort()
  }, [])

  return useMemo(() => ({ conflicts: mergeFeed(CONFLICTS, feed), updatedAt: feedUpdatedAt(feed) }), [feed])
}
