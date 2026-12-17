CREATE TABLE admin_user (
    id INT PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    last_login_at TIMESTAMP(3) NULL
);

CREATE TABLE profile (
    id INT PRIMARY KEY,
    name VARCHAR(32) NOT NULL,
    role VARCHAR(40) NOT NULL DEFAULT '',
    intro VARCHAR(80) NOT NULL DEFAULT '',
    skills TEXT NOT NULL,
    bio TEXT NOT NULL,
    email VARCHAR(254) NOT NULL DEFAULT '',
    github VARCHAR(500) NOT NULL DEFAULT '',
    website VARCHAR(500) NOT NULL DEFAULT ''
);

ALTER TABLE portfolio RENAME TO site_setting;
ALTER TABLE site_setting ADD COLUMN name VARCHAR(32) NOT NULL DEFAULT '栈边';
ALTER TABLE site_setting ADD COLUMN headline VARCHAR(48) NOT NULL DEFAULT '开发手记';
ALTER TABLE site_setting ADD COLUMN description VARCHAR(180) NOT NULL DEFAULT '写代码，做项目，记录一路遇到的问题。';
ALTER TABLE site_setting ADD COLUMN logo VARCHAR(100) NOT NULL DEFAULT '';
