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
    void increment(LocalDate date, String path);

    @Insert(INSERT + "SELECT #{date}, CONCAT('/articles/', id) FROM article WHERE id = #{id} AND "
            + ArticleVisibility.VISIBLE + INCREMENT)
    void article(LocalDate date, String id);

    @Insert(INSERT + "SELECT #{date}, CONCAT('/projects/', id) FROM project WHERE id = #{id} AND NOT hidden" + INCREMENT)
    void project(LocalDate date, String id);

    @Insert(INSERT + "SELECT #{date}, CONCAT('/series/', id) FROM article_series WHERE id = #{id}"
            + " AND EXISTS (SELECT 1 FROM article WHERE series_id = article_series.id AND " + ArticleVisibility.VISIBLE + ")" + INCREMENT)
    void series(LocalDate date, String id);

    @Select("SELECT COALESCE(SUM(hits), 0) FROM daily_stats WHERE path <> 'resume'")
    long totalViews();

    @MapKey("date")
    @Select("""
            SELECT stat_date,
                   SUM(CASE WHEN path <> 'resume' THEN hits ELSE 0 END) AS views,
                   SUM(CASE WHEN path = '/about' THEN hits ELSE 0 END) AS about,
                   SUM(CASE WHEN path = 'resume' THEN hits ELSE 0 END) AS downloads
            FROM daily_stats WHERE stat_date BETWEEN #{start} AND #{end} GROUP BY stat_date
            """)
    Map<LocalDate, Day> daily(LocalDate start, LocalDate end);

    @Select("""
            SELECT id, title, SUM(hits) AS views FROM daily_stats
            JOIN article ON path = CONCAT('/articles/', id)
            WHERE stat_date BETWEEN #{start} AND #{end} AND
            """ + ArticleVisibility.VISIBLE + " GROUP BY id, title ORDER BY views DESC, id LIMIT 5")
    List<Rank> articles(LocalDate start, LocalDate end);

    @Select("""
            SELECT id, name, SUM(hits) AS views FROM daily_stats
            JOIN project ON path = CONCAT('/projects/', id)
            WHERE stat_date BETWEEN #{start} AND #{end} AND NOT hidden
            GROUP BY id, name ORDER BY views DESC, id LIMIT 5
            """)
    List<Rank> projects(LocalDate start, LocalDate end);
}
