package io.github.lvpgit.blog.module.statistics.mapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import io.github.lvpgit.blog.common.sql.ArticleVisibility;
import io.github.lvpgit.blog.module.statistics.dto.StatsOverview.Day;
import io.github.lvpgit.blog.module.statistics.dto.StatsOverview.Rank;
import org.apache.ibatis.annotations.*;

@Mapper
public interface StatsMapper {
    String INSERT = "INSERT INTO daily_stats (stat_date, path) ";
    String INCREMENT = " ON DUPLICATE KEY UPDATE hits = hits + 1";

    @Insert(INSERT + "VALUES (#{date}, #{path})" + INCREMENT)
    int increment(LocalDate date, String path);

    // 只有开启 UV 统计的日期才有这一行，零访客与没有采集记录分开。
    @Insert("INSERT IGNORE INTO daily_stats (stat_date, path, hits) VALUES (#{date}, 'visitors', 0)")
    void startDay(LocalDate date);

    @Insert(INSERT + "SELECT #{date}, CONCAT('/articles/', id) FROM article WHERE id = #{id} AND "
            + ArticleVisibility.VISIBLE + INCREMENT)
    int article(LocalDate date, String id);

    @Insert(INSERT + "SELECT #{date}, CONCAT('/projects/', id) FROM project WHERE id = #{id} AND NOT hidden" + INCREMENT)
    int project(LocalDate date, String id);

    @Insert(INSERT + "SELECT #{date}, CONCAT('/series/', id) FROM article_series WHERE id = #{id}"
            + " AND EXISTS (SELECT 1 FROM article WHERE series_id = article_series.id AND " + ArticleVisibility.VISIBLE + ")" + INCREMENT)
    int series(LocalDate date, String id);

    @Select("SELECT COALESCE(SUM(hits), 0) FROM daily_stats WHERE path LIKE '/%'")
    long totalViews();

    @MapKey("date")
    @Select("""
            SELECT stat_date,
                   SUM(CASE WHEN path LIKE '/%' THEN hits ELSE 0 END) AS views,
                   SUM(CASE WHEN path = '/about' THEN hits ELSE 0 END) AS about,
                   SUM(CASE WHEN path = 'resume' THEN hits ELSE 0 END) AS downloads,
                   MAX(CASE WHEN path = 'visitors' THEN hits END) AS visitors,
                   SUM(CASE WHEN path LIKE '/articles/%' THEN hits ELSE 0 END) AS article_views,
                   SUM(CASE WHEN path LIKE '/projects/%' THEN hits ELSE 0 END) AS project_views
            FROM daily_stats WHERE stat_date BETWEEN #{start} AND #{end} GROUP BY stat_date
            """)
    Map<LocalDate, Day> daily(LocalDate start, LocalDate end);

    // 同一次分组计算本期和上期。只有本期有访问的内容参与排名，避免上期热文挤入本期。
    String RANK_VIEWS = """
            SUM(CASE WHEN stat_date >= #{start} THEN hits ELSE 0 END) AS views,
            SUM(CASE WHEN stat_date < #{start} THEN hits ELSE 0 END) AS previous_views
            FROM daily_stats
            """;
    String RANK_ORDER = " HAVING MAX(stat_date) >= #{start} ORDER BY views DESC, id LIMIT 5";

    @Select("SELECT id, title, " + RANK_VIEWS + """
            JOIN article ON path = CONCAT('/articles/', id)
            WHERE stat_date BETWEEN #{previous} AND #{end} AND
            """ + ArticleVisibility.VISIBLE + " GROUP BY id, title" + RANK_ORDER)
    List<Rank> articles(LocalDate previous, LocalDate start, LocalDate end);

    @Select("SELECT id, name, " + RANK_VIEWS + """
            JOIN project ON path = CONCAT('/projects/', id)
            WHERE stat_date BETWEEN #{previous} AND #{end} AND NOT hidden
            GROUP BY id, name
            """ + RANK_ORDER)
    List<Rank> projects(LocalDate previous, LocalDate start, LocalDate end);
}
