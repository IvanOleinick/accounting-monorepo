import postRepository from '../repositories/post.repository.js';
import {HttpError} from '../errors.js';

function requirePost(post) {
    if (!post) throw new HttpError(404, 'Post not found.');
    return post;
}

class PostService {
    async createPost(author, {title, content, tags}) {
        return postRepository.createPost({title, content, tags, author});
    }

    async getPostById(id) {
        return requirePost(await postRepository.findPostById(id));
    }

    async addLike(postId) {
        return requirePost(await postRepository.addLike(postId));
    }

    async getPostsByAuthor(author) {
        return postRepository.findPostByAuthor(author);
    }

    async addComment(postId, commenter, message) {
        return requirePost(await postRepository.addComment(postId, {user: commenter, message}));
    }

    async deletePost(postId) {
        return requirePost(await postRepository.deletePost(postId));
    }

    async getPostsByTags(values) {
        const tags = [values].flat().flatMap(value => value.split(','))
            .map(tag => tag.trim().toLowerCase()).filter(Boolean);
        return postRepository.findPostsByTags(tags);
    }

    async getPostsByPeriod(dateFrom, dateTo) {
        return postRepository.findPostsByPeriod(new Date(dateFrom), new Date(dateTo));
    }

    async updatePost(postId, data) {
        return requirePost(await postRepository.updatePost(postId, data));
    }
}

export default new PostService();
