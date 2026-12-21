package io.github.lvpgit.blog.module.project.entity;

import java.util.List;

import com.baomidou.mybatisplus.annotation.*;
import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.lvpgit.blog.common.validation.LinkPatterns;
import io.github.lvpgit.blog.module.media.ImageLinks;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

@TableName(autoResultMap = true)
public class Project {
    @TableId(type = IdType.INPUT)
    @NotBlank @Pattern(regexp = "[a-z0-9-]{1,64}")
    public String id;
    @NotBlank @Size(max = 48)
    public String name;
    @Size(max = 48)
    public String title = "";
    @NotNull @Pattern(regexp = "开发中|迭代中|已完成|已归档")
    public String status = "开发中";
    @TableField(typeHandler = Jackson3TypeHandler.class)
    @NotNull @Size(max = 12)
    public List<@Size(max = 32) String> stack = List.of();
    @Size(max = 300)
    public String summary = "";
    @Size(max = 1500)
    public String note = "";
    @Pattern(regexp = LinkPatterns.WEB) @Size(max = 500)
    public String repo = "";
    @Pattern(regexp = LinkPatterns.WEB) @Size(max = 500)
    public String demo = "";
    @Size(max = 40)
    public String period = "";
    @Size(max = 48)
    public String role = "";
    @NotNull @Pattern(regexp = ImageLinks.OPTIONAL)
    public String cover = "";
    @NotNull @Pattern(regexp = ImageLinks.OPTIONAL)
    public String diagram = "";
    @Size(max = 3000)
    public String architecture = "";
    @Size(max = 3000)
    public String challenge = "";
    @Size(max = 3000)
    public String outcome = "";
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    @Pattern(regexp = "[a-z0-9-]{0,64}")
    public String leadArticleId;
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    @TableField(typeHandler = Jackson3TypeHandler.class)
    @NotNull @Size(max = 3)
    public List<@NotNull @Valid Metric> metrics = List.of();

    public record Metric(@NotBlank @Size(max = 24) String label, @NotBlank @Size(max = 32) String value,
                         @Size(max = 120) String context) {}

    @Size(max = 6000)
    public String snippet = "";
    public boolean searchDemo;
    public Boolean hidden;
    @JsonIgnore
    public long position;
}
