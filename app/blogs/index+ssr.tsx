import { useLoader } from 'one'

import { blogListLoader } from '~/blog/lib/blog-list-loader'
import { BlogListScreen } from '~/blog/screens/BlogListScreen'

export async function loader() {
  return blogListLoader()
}

/** Legacy `/blogs` URL from sheconomy_web. */
export default function BlogsAliasPage() {
  const bootstrap = useLoader(loader)
  return <BlogListScreen bootstrap={bootstrap} />
}
