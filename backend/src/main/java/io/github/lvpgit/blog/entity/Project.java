package io.github.lvpgit.blog.entity;

import java.util.List;

import com.baomidou.mybatisplus.annotation.*;
import com.baomidou.mybatisplus.extension.handlers.Jackson3TypeHandler;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.*;

@TableName(autoResultMap = true)
public class Project {
    static final String LINK = "(?:https?://[^\\s/@?#]+(?:[/?#]\\S*)?)?";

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
    @Pattern(regexp = LINK) @Size(max = 500)
    public String repo = "";
    @Pattern(regexp = LINK) @Size(max = 500)
    public String demo = "";
    @JsonIgnore
    public long position;
}
