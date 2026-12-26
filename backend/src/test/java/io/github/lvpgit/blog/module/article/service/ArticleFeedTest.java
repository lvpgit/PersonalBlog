package io.github.lvpgit.blog.module.article.service;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.stream.IntStream;

import io.github.lvpgit.blog.common.dto.ArticleLink;
import io.github.lvpgit.blog.module.article.dto.ArticlePage.TagCount;
import io.github.lvpgit.blog.module.article.dto.FeedItem;
import io.github.lvpgit.blog.module.article.dto.Sitemap;
import io.github.lvpgit.blog.module.article.entity.Article;
import io.github.lvpgit.blog.module.article.mapper.ArticleMapper;
import io.github.lvpgit.blog.module.project.service.ProjectService;
import io.github.lvpgit.blog.module.system.service.PortfolioService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ArticleFeedTest {
    @Autowired ArticleService articles;
    @Autowired PortfolioService portfolio;
    @Autowired ProjectService projects;
    @Autowired ArticleMapper mapper;

    private Article post(int index) {
        var post = new Article();
        post.id = "feed-" + String.format("%03d", index);
        post.date = LocalDate.of(2030, 1, 2);
        post.title = "并发样本 " + index;
        post.body = "正文检索";
        post.tags = List.of("批处理");
        return post;
    }

    @Test
    void filtersBeforePagingAndBreaksTiesById() {
        int inserted = 0;
        for (int count : new int[]{0, 1, 10, 11, 200}) {
            while (inserted < count) mapper.insert(post(++inserted));
            var last = articles.page(999, "notes", "批处理", "");
            assertThat(last.total()).isEqualTo(count);
            assertThat(last.page()).isEqualTo(Math.max(1, Math.ceilDiv(count, 10)));
            assertThat(last.items()).hasSize(count - (last.page() - 1) * 10);
        }
        var ids = IntStream.rangeClosed(1, 20).boxed().flatMap(page ->
                articles.page(page, "", "", "并发样本 正文检索").items().stream()).toList();
        assertThat(ids).hasSize(200).allMatch(article -> article.body == null);
        assertThat(ids).extracting(a -> a.id).doesNotHaveDuplicates().isSortedAccordingTo(Comparator.reverseOrder());
        assertThat(articles.page(1, "projects", "批处理", "").total()).isZero();
        assertThat(articles.page(1, "", "处理", "").total()).isZero();
        var feed = portfolio.rss().items();
        assertThat(feed).hasSize(20).extracting(FeedItem::id)
                .containsExactlyElementsOf(ids.stream().limit(20).map(article -> article.id).toList());
        assertThat(feed.getFirst().publishedAt()).isNull();
        var map = articles.sitemap();
        assertThat(map.articles()).filteredOn(p -> p.year() == 2030).hasSize(200);
        assertThat(map.articlePages()).isEqualTo(articles.page(999, "", "", "").page());
    }

    @Test
    void searchRanksAllMatchesBeforePagingAndReturnsOnlyTheMatchingWindow() {
        for (int i = 1; i <= 14; i++) {
            var item = post(i);
            item.body = "不用返回的开头" + "段落文字".repeat(400) + "\n@Transactional(readOnly = true)\n"
                    + "段落文字".repeat(400) + "不用返回的末尾";
            item.pinned = i == 14;
            if (i == 1) item.title = "使用 @Transactional";
            if (i == 2) item.tags = List.of("@Transactional", "Java");
            if (i == 3) item.summary = "学会 @Transactional";
            if (i == 4) item.draft = true;
            if (i == 5) item.withdrawn = true;
            mapper.insert(item);
        }
        var result = articles.page(1, "", "", "  @transactional  ");
        assertThat(result.total()).isEqualTo(12);
        assertThat(result.items()).extracting(a -> a.id)
                .startsWith("feed-001", "feed-002", "feed-003", "feed-014");
        assertThat(result.items()).allSatisfy(a -> {
            assertThat(a.body).isNull();
            assertThat(a.snippet).contains("@Transactional(readOnly = true)").hasSizeLessThanOrEqualTo(212)
                    .doesNotContain("不用返回");
            assertThat(a.date).isEqualTo(LocalDate.of(2030, 1, 2));
        });
        assertThat(result.items().get(1).tags).containsExactly("@Transactional", "Java");
        assertThat(articles.page(2, "", "", "@Transactional").items()).extracting(a -> a.id)
                .containsExactly("feed-007", "feed-006");
        assertThat(articles.page(1, "", "Java", "Java readonly").items()).singleElement()
                .satisfies(a -> assertThat(a.snippet).contains("readOnly"));
        assertThat(articles.page(1, "", "", "").items()).allMatch(a -> a.snippet == null && a.body == null);
    }

    @Test
    void searchClampsPagesAfterFilteringAndKeepsEveryHit() {
        for (int i = 1; i <= 23; i++) {
            var article = post(i);
            article.project = i == 23 ? "needle" : null;
            article.draft = i == 22;
            article.withdrawn = i == 21;
            mapper.insert(article);
        }
        var last = articles.page(Integer.MAX_VALUE, "notes", "批处理", "正文检索");
        assertThat(last.total()).isEqualTo(20);
        assertThat(last.page()).isEqualTo(2);
        assertThat(last.items()).hasSize(10).extracting(a -> a.id).doesNotHaveDuplicates()
                .startsWith("feed-010").endsWith("feed-001");

        var partial = articles.page(99, "", "", "正文检索");
        assertThat(partial.total()).isEqualTo(21);
        assertThat(partial.page()).isEqualTo(3);
        assertThat(partial.items()).extracting(a -> a.id).containsExactly("feed-001");

        var missing = articles.page(999, "", "", "无匹配结果");
        assertThat(missing.total()).isZero();
        assertThat(missing.page()).isOne();
        assertThat(missing.items()).isEmpty();
    }

    @Test
    void tagCountsMatchTheWholeFilteredFeedAndCountEachPublicArticleOnce() {
        for (int i = 1; i <= 18; i++) {
            var item = post(i);
            item.tags = i <= 12 ? List.of("Go", "批处理", "Go") : List.of("go", "批处理", "C++", " ");
            item.project = i == 13 ? "needle" : null;
            item.featured = i == 14;
            item.draft = i == 16;
            item.withdrawn = i == 17;
            if (i == 18) item.purgeAt = 1L;
            mapper.insert(item);
        }

        var query = "并发样本 正文检索";
        var counts = articles.tagCounts("", query);
        assertThat(counts).containsExactly(new TagCount("批处理", 15), new TagCount("Go", 12),
                new TagCount("C++", 3), new TagCount("go", 3));
        for (var count : counts) {
            assertThat(articles.page(1, "", count.name(), query).total()).isEqualTo(count.total());
        }
        assertThat(articles.tagCounts("notes", query)).contains(new TagCount("批处理", 14));
        assertThat(articles.tagCounts("featured", query)).containsExactly(new TagCount("C++", 1),
                new TagCount("go", 1), new TagCount("批处理", 1));
        assertThat(articles.tagCounts("projects", query)).contains(new TagCount("go", 1));
        var project = projects.detail("needle").project();
        project.hidden = true;
        portfolio.saveProject(project, false, portfolio.view().revision(), null);
        assertThat(articles.tagCounts("projects", query)).isEmpty();
        assertThat(articles.tagCounts("", query)).isEqualTo(articles.tagCounts("notes", query));
    }

    @Test
    void neighborsCompareDateThenVersionThenIdInBothDirections() {
        for (int i = 1; i <= 6; i++) {
            var article = post(i);
            article.project = "needle";
            article.date = article.date.plusDays(i == 1 ? 1 : 0);
            article.changedAt = switch (i) {
                case 2 -> 3;
                case 3, 4 -> 2;
                default -> 1;
            };
            mapper.insert(article);
        }
        var order = List.of("feed-005", "feed-006", "feed-003", "feed-004", "feed-002", "feed-001");
        for (int i = 1; i < order.size(); i++) {
            assertThat(articles.detail(order.get(i)).previous().id()).isEqualTo(order.get(i - 1));
            assertThat(articles.detail(order.get(i - 1)).next().id()).isEqualTo(order.get(i));
        }
    }

    @Test
    void searchTreatsPunctuationLiterallyAndOmitsUnrelatedBodyText() {
        var item = post(1);
        item.title = "C++ 与 50%_ 折扣";
        item.body = "不应展示的无关段落";
        mapper.insert(item);
        assertThat(articles.page(1, "", "", "C++　50%_ c++").items()).singleElement().satisfies(hit -> {
            assertThat(hit.snippet).isNull();
            assertThat(hit.body).isNull();
        });
        assertThat(articles.page(1, "", "", "50%a").items()).isEmpty();
        assertThat(articles.page(1, "", "", "C++ 缺少词").items()).isEmpty();
    }

    @Test
    void subscriptionKeepsFirstPublicationAndSitemapTracksOnlyPublishedRevisions() {
        var first = articles.save(post(1), true, null, null);
        var edit = post(1);
        edit.title = "修订标题";
        var draft = articles.save(edit, false, first.changedAt(), null);
        assertThat(portfolio.rss().items()).filteredOn(item -> item.id().equals(edit.id))
                .extracting(FeedItem::title).containsExactly(first.published().title);
        var revision = articles.save(edit, true, draft.changedAt(), null);
        articles.manage(edit.id, ArticleService.Action.PIN, revision.changedAt());

        var item = portfolio.rss().items().stream().filter(row -> row.id().equals(edit.id)).findFirst().orElseThrow();
        assertThat(item.title()).isEqualTo(edit.title);
        assertThat(item.publishedAt()).isEqualTo(first.changedAt());
        assertThat(articles.sitemap().articles()).filteredOn(p -> p.id().equals(edit.id))
                .extracting(Sitemap.Page::modifiedAt).containsExactly(revision.changedAt());
    }

    @Test
    void pinAndFeatureApplyToDifferentListsAndTagsAreExact() {
        for (int i = 1; i <= 12; i++) {
            var article = post(i);
            article.pinned = i == 1;
            article.featured = i == 2;
            article.tags = List.of("Go", "50%_\"开发");
            mapper.insert(article);
        }
        assertThat(articles.page(1, "", "Go", "").items().getFirst().id).isEqualTo("feed-001");
        assertThat(articles.page(1, "featured", "50%_\"开发", "").items()).extracting(a -> a.id)
                .containsExactly("feed-002");
        assertThat(articles.page(1, "", "go", "并发样本").items()).isEmpty();
        assertThat(articles.recent(true)).extracting(a -> a.id).containsExactly("feed-002", "feed-012", "feed-011", "feed-010");
        assertThat(articles.recent(false)).extracting(a -> a.id).containsExactly("feed-012", "feed-011", "feed-010");
    }

    @Test
    void seriesAndArchiveRespectVisibilityAndProjectBoundaries() {
        for (int i = 1; i <= 8; i++) {
            var article = post(i);
            article.project = i == 2 || i == 6 ? null : "needle";
            article.draft = i == 3;
            article.withdrawn = i == 5;
            mapper.insert(article);
        }
        var detail = articles.detail("feed-004");
        assertThat(detail.previous().id()).isEqualTo("feed-001");
        assertThat(detail.next().id()).isEqualTo("feed-007");
        assertThat(articles.detail("feed-002").next().id()).isEqualTo("feed-006");
        var archive = articles.archive(null);
        assertThat(archive.year()).isEqualTo(2030);
        assertThat(archive.years().getFirst().total()).isEqualTo(6);
        assertThat(archive.items()).extracting(ArticleLink::id)
                .containsExactly("feed-008", "feed-007", "feed-006", "feed-004", "feed-002", "feed-001");
        assertThat(articles.archive(2025).items()).allMatch(item -> item.date().getYear() == 2025);
        var page = projects.detail("needle");
        assertThat(page.records()).extracting(ArticleLink::id)
                .endsWith("feed-001", "feed-004", "feed-007", "feed-008");
        assertThat(articles.projectCounts().get("needle")).isEqualTo(page.records().size());
        page.project().hidden = true;
        portfolio.saveProject(page.project(), false, portfolio.view().revision(), null);
        assertThat(projects.previewRecords("needle")).isEqualTo(page.records());
        assertThat(articles.projectCounts()).doesNotContainKey("needle");
        assertThat(articles.archive(2030).items()).extracting(ArticleLink::id).containsExactly("feed-006", "feed-002");
        assertThat(articles.page(1, "projects", "", "并发样本").items()).isEmpty();
        assertThat(articles.recent(true)).noneMatch(a -> "needle".equals(a.project));
        assertThat(articles.sitemap().projects()).doesNotContain("needle");
        assertThat(articles.sitemap().articles()).filteredOn(p -> p.year() == 2030)
                .extracting(Sitemap.Page::id).containsExactly("feed-006", "feed-002");
        assertThat(portfolio.rss().items()).filteredOn(p -> p.date().getYear() == 2030)
                .extracting(FeedItem::id).containsExactly("feed-006", "feed-002");
    }
}
