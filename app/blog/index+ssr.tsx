import { useLoader } from 'one'

import { blogListLoader } from '~/blog/lib/blog-list-loader'
import { BlogListScreen } from '~/blog/screens/BlogListScreen'

export async function loader() {
  return blogListLoader()
}

export default function BlogPage() {
  const bootstrap = useLoader(loader)
  return <BlogListScreen bootstrap={bootstrap} />
}
