import { LectionPage } from '@/app/components/lection-page'
import { getLection } from '@/service/words'
import { getTargetYear } from '@/service/year'
import './page.scss'

/** 해가 바뀌면 연도 표기가 따라오도록 1시간마다 다시 만든다 */
export const revalidate = 3600

export default async function Home() {
  const words = await getLection()

  return <LectionPage words={words} year={getTargetYear()} />
}
