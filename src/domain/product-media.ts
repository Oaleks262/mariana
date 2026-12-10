export const stagingDemoImageId = "d0000000-0000-4000-8d00-000000000001";
export const isStagingDemoImage = (id: string) => /^d0000000-0000-4000-8d00-\d{12}$/.test(id);

export function productMediaUrl(id: string, thumbnail = false) {
  return `/api/media/${isStagingDemoImage(id) ? stagingDemoImageId : id}${thumbnail ? "?size=thumb" : ""}`;
}
