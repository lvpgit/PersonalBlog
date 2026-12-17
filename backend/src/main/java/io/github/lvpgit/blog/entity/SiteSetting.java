package io.github.lvpgit.blog.entity;

import com.baomidou.mybatisplus.annotation.*;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.*;

public class SiteSetting {
    static final String IMAGE = "(?:" + ImageLinks.PREFIX + ImageLinks.FILE + ")?";

    @JsonIgnore @TableId(type = IdType.INPUT)
    public Integer id = 1;
    @JsonIgnore
    public long revision;
    @JsonIgnore @TableField(updateStrategy = FieldStrategy.ALWAYS)
    public String featuredId;
    @NotBlank @Size(max = 32)
    public String name;
    @NotBlank @Size(max = 48)
    public String headline;
    @NotNull @Size(max = 180)
    public String description;
    @NotNull @Pattern(regexp = IMAGE)
    public String logo;
}
