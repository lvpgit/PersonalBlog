package io.github.lvpgit.blog.module.auth.entity;

import java.time.Instant;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.fasterxml.jackson.annotation.JsonIgnore;

public class AdminUser {
    @TableId(type = IdType.INPUT)
    public Integer id = 1;
    public String username;
    @JsonIgnore
    public String passwordHash;
    public Instant lastLoginAt;
}
