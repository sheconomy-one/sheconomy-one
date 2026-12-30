import { blogListLoader } from '~/blog/lib/blog-list-loader'
import { BlogListScreen } from '~/blog/screens/BlogListScreen'
import { SpaLoaderScreen } from '~/components/navigation/SpaLoaderScreen'

export async function loader() {
  return blogListLoader()
}

/** Legacy `/blogs` URL from sheconomy_web. */
export default function BlogsAliasPage() {
  return (
    <SpaLoaderScreen loader={loader}>
      {(bootstrap) => <BlogListScreen bootstrap={bootstrap} />}
    </SpaLoaderScreen>
  )
}
