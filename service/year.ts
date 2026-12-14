/** 뽑을 말씀의 연도. 11월부터는 다음 해 (서울 시간 기준) */
export const getTargetYear = () => {
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000)

  return now.getUTCMonth() >= 10 ? now.getUTCFullYear() + 1 : now.getUTCFullYear()
}
