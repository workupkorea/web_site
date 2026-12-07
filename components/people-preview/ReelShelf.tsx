import { toEmbedUrl, type FeedPost } from "@/data/people-preview";

// 인스타 임베드의 계정 줄(위)과 좋아요·댓글(아래)을 틀 밖으로 밀어 사진·영상만 보여준다.
const IG_HEADER_PX = 54;
const FRAME_RATIO = 4 / 3; // 카드 틀의 세로/가로(3:4)

export default function ReelShelf({ posts }: { posts: FeedPost[] }) {
  return (
    <ul className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(min(100%,326px),1fr))] gap-4">
      {posts.map(({ handle, url, ratio, field }) => {
        const src = toEmbedUrl(url);
        if (!src) return null;
        // 틀보다 짧은 게시물은 좌우를 조금 넘기게 키워 아래 흰 여백을 없앤다.
        const width = Math.max(1, FRAME_RATIO / ratio) * 100;
        return (
          <li key={url} className="border border-gray-200 bg-white">
            <div className="flex items-center justify-between gap-3 px-3">
              <a
                href={`https://www.instagram.com/${handle}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[48px] min-w-0 items-center text-[14px] font-semibold hover:text-[#E5541B]"
              >
                <span className="truncate">@{handle}</span>
              </a>
              {field && <span className="shrink-0 text-[12px] text-gray-500">{field}</span>}
            </div>
            <div className="relative aspect-[3/4] overflow-hidden bg-gray-100">
              {/* loading="lazy": 화면에 가까워질 때만 인스타를 불러온다 */}
              <iframe
                src={src}
                title={`@${handle} 게시물`}
                loading="lazy"
                scrolling="no"
                allow="encrypted-media; fullscreen"
                className="absolute max-w-none border-0"
                style={{
                  top: -IG_HEADER_PX,
                  left: `${(100 - width) / 2}%`,
                  width: `${width}%`,
                  height: `calc(100% + ${IG_HEADER_PX * 6}px)`,
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
